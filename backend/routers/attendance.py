import csv
import io
from collections import defaultdict
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from sqlalchemy.orm import Session, joinedload

from backend.database.connection import get_db
from backend.models.attendance import Attendance
from backend.models.department import Department
from backend.models.employee import Employee
from backend.models.shift import Shift, Timetable
from backend.routers.user import ensure_self_or_hr, get_current_user, require_roles
from backend.schemas.attendance import (
    AttendanceCreate,
    AttendanceDetailedReportResponse,
    AttendanceEmployeeSummaryRow,
    AttendanceResponse,
    BulkShiftAssignRequest,
    ShiftCreate,
    ShiftResponse,
    TimetableCreate,
    TimetableResponse,
)
from backend.services.attendance_calc import evaluate_shift_metrics


router = APIRouter(
    prefix="/attendance",
    tags=["Attendance"],
)


def _serialize_attendance(rec: Attendance) -> dict:
    emp = rec.employee
    shift = rec.shift
    return {
        "id": rec.id,
        "employee_id": rec.employee_id,
        "attendance_date": rec.attendance_date,
        "status": rec.status,
        "check_in": rec.check_in,
        "check_out": rec.check_out,
        "shift_id": rec.shift_id,
        "device_id": rec.device_id,
        "worked_minutes": rec.worked_minutes,
        "late_minutes": rec.late_minutes or 0,
        "overtime_minutes": rec.overtime_minutes or 0,
        "source": rec.source or "Manual",
        "remarks": rec.remarks,
        "employee_code": emp.employee_id if emp else None,
        "employee_name": emp.name if emp else None,
        "department_name": emp.department_name if emp else None,
        "branch_area": emp.branch_area if emp else None,
        "shift_name": shift.shift_name if shift else (emp.shift_name if emp else None),
    }


def _attendance_query(db: Session):
    return db.query(Attendance).options(
        joinedload(Attendance.employee).joinedload(Employee.department),
        joinedload(Attendance.employee).joinedload(Employee.shift),
        joinedload(Attendance.shift),
    )


# ---------------------------------------------------------------------------
# Timetables Management
# ---------------------------------------------------------------------------
@router.get("/timetables", response_model=list[TimetableResponse])
def list_timetables(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(Timetable).order_by(Timetable.name.asc()).all()


@router.post("/timetables", response_model=TimetableResponse)
def create_timetable(
    data: TimetableCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    code = data.code.strip().upper()
    name = data.name.strip()
    if db.query(Timetable).filter((Timetable.code == code) | (Timetable.name == name)).first():
        raise HTTPException(status_code=409, detail="Timetable code or name already exists.")

    if not data.is_overnight and data.check_out_time <= data.check_in_time:
        raise HTTPException(
            status_code=400,
            detail="Check-out time must be later than check-in time unless Overnight shift is enabled.",
        )

    tt = Timetable(
        **{
            **data.model_dump(),
            "code": code,
            "name": name,
            "description": data.description.strip() if data.description else None,
        }
    )
    db.add(tt)
    db.commit()
    db.refresh(tt)
    return tt


@router.put("/timetables/{timetable_id}", response_model=TimetableResponse)
def update_timetable(
    timetable_id: int,
    data: TimetableCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    tt = db.query(Timetable).filter(Timetable.id == timetable_id).first()
    if tt is None:
        raise HTTPException(status_code=404, detail="Timetable not found.")

    code = data.code.strip().upper()
    name = data.name.strip()
    dup = (
        db.query(Timetable)
        .filter(
            Timetable.id != timetable_id,
            (Timetable.code == code) | (Timetable.name == name),
        )
        .first()
    )
    if dup:
        raise HTTPException(status_code=409, detail="Another timetable already uses this code or name.")

    if not data.is_overnight and data.check_out_time <= data.check_in_time:
        raise HTTPException(
            status_code=400,
            detail="Check-out time must be later than check-in time unless Overnight shift is enabled.",
        )

    for k, v in data.model_dump().items():
        setattr(tt, k, v)
    tt.code = code
    tt.name = name
    tt.description = data.description.strip() if data.description else None
    db.commit()
    db.refresh(tt)
    return tt


@router.delete("/timetables/{timetable_id}")
def delete_timetable(
    timetable_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    tt = db.query(Timetable).filter(Timetable.id == timetable_id).first()
    if tt is None:
        raise HTTPException(status_code=404, detail="Timetable not found.")

    linked_shifts = db.query(Shift).filter(Shift.timetable_id == timetable_id).count()
    if linked_shifts > 0:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete timetable while shifts are linked to it.",
        )
    db.delete(tt)
    db.commit()
    return {"message": "Timetable deleted successfully"}


# ---------------------------------------------------------------------------
# Shifts Management & Employee Assignment
# ---------------------------------------------------------------------------
def _serialize_shift(shift: Shift, employee_count: int) -> dict:
    return {
        "id": shift.id,
        "shift_code": shift.shift_code,
        "shift_name": shift.shift_name,
        "timetable_id": shift.timetable_id,
        "work_days": shift.work_days,
        "is_default": shift.is_default,
        "description": shift.description,
        "timetable_name": shift.timetable_name,
        "check_in_time": shift.check_in_time,
        "check_out_time": shift.check_out_time,
        "employee_count": employee_count,
    }


@router.get("/shifts", response_model=list[ShiftResponse])
def list_shifts(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shifts = db.query(Shift).options(joinedload(Shift.timetable)).order_by(Shift.shift_name.asc()).all()
    counts = defaultdict(int)
    for (sid,) in db.query(Employee.shift_id).filter(Employee.shift_id.isnot(None)).all():
        counts[sid] += 1
    return [_serialize_shift(s, counts[s.id]) for s in shifts]


@router.post("/shifts", response_model=ShiftResponse)
def create_shift(
    data: ShiftCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    tt = db.query(Timetable).filter(Timetable.id == data.timetable_id).first()
    if tt is None:
        raise HTTPException(status_code=404, detail="Timetable not found.")

    code = data.shift_code.strip().upper()
    name = data.shift_name.strip()
    if db.query(Shift).filter((Shift.shift_code == code) | (Shift.shift_name == name)).first():
        raise HTTPException(status_code=409, detail="Shift code or name already exists.")

    if data.is_default:
        db.query(Shift).update({Shift.is_default: False})

    shift = Shift(
        shift_code=code,
        shift_name=name,
        timetable_id=data.timetable_id,
        work_days=data.work_days.strip() or "Mon,Tue,Wed,Thu,Fri",
        is_default=data.is_default,
        description=data.description.strip() if data.description else None,
    )
    db.add(shift)
    db.commit()

    loaded = db.query(Shift).options(joinedload(Shift.timetable)).filter(Shift.id == shift.id).first()
    return _serialize_shift(loaded, 0)


@router.put("/shifts/{shift_id}", response_model=ShiftResponse)
def update_shift(
    shift_id: int,
    data: ShiftCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    shift = db.query(Shift).filter(Shift.id == shift_id).first()
    if shift is None:
        raise HTTPException(status_code=404, detail="Shift not found.")

    tt = db.query(Timetable).filter(Timetable.id == data.timetable_id).first()
    if tt is None:
        raise HTTPException(status_code=404, detail="Timetable not found.")

    code = data.shift_code.strip().upper()
    name = data.shift_name.strip()
    dup = (
        db.query(Shift)
        .filter(Shift.id != shift_id, (Shift.shift_code == code) | (Shift.shift_name == name))
        .first()
    )
    if dup:
        raise HTTPException(status_code=409, detail="Another shift already uses this code or name.")

    if data.is_default:
        db.query(Shift).filter(Shift.id != shift_id).update({Shift.is_default: False})

    shift.shift_code = code
    shift.shift_name = name
    shift.timetable_id = data.timetable_id
    shift.work_days = data.work_days.strip() or "Mon,Tue,Wed,Thu,Fri"
    shift.is_default = data.is_default
    shift.description = data.description.strip() if data.description else None
    db.commit()

    loaded = db.query(Shift).options(joinedload(Shift.timetable)).filter(Shift.id == shift_id).first()
    emp_count = db.query(Employee).filter(Employee.shift_id == shift_id).count()
    return _serialize_shift(loaded, emp_count)


@router.delete("/shifts/{shift_id}")
def delete_shift(
    shift_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    shift = db.query(Shift).filter(Shift.id == shift_id).first()
    if shift is None:
        raise HTTPException(status_code=404, detail="Shift not found.")

    db.query(Employee).filter(Employee.shift_id == shift_id).update({Employee.shift_id: None})
    db.delete(shift)
    db.commit()
    return {"message": "Shift deleted successfully"}


@router.post("/shifts/{shift_id}/assign")
def bulk_assign_shift(
    shift_id: int,
    body: BulkShiftAssignRequest,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    shift = db.query(Shift).filter(Shift.id == shift_id).first()
    if shift is None:
        raise HTTPException(status_code=404, detail="Shift not found.")
    if not body.employee_ids:
        raise HTTPException(status_code=400, detail="Select at least one employee.")

    updated = (
        db.query(Employee)
        .filter(Employee.id.in_(body.employee_ids))
        .update({Employee.shift_id: shift_id}, synchronize_session=False)
    )
    db.commit()
    return {
        "message": f"Assigned {updated} employees to {shift.shift_name}.",
        "assigned_count": updated,
    }


# ---------------------------------------------------------------------------
# Attendance Reports & Exports (Excel / CSV)
# ---------------------------------------------------------------------------
def _query_filtered_attendance(
    db: Session,
    start_date: date | None = None,
    end_date: date | None = None,
    department_id: int | None = None,
    branch_area: str | None = None,
    shift_id: int | None = None,
    employee_id: int | None = None,
    status: str | None = None,
) -> list[Attendance]:
    query = _attendance_query(db).join(Employee, Attendance.employee_id == Employee.id)

    if start_date:
        query = query.filter(Attendance.attendance_date >= start_date)
    if end_date:
        query = query.filter(Attendance.attendance_date <= end_date)
    if department_id is not None:
        query = query.filter(Employee.department_id == department_id)
    if branch_area:
        query = query.filter(Employee.branch_area.ilike(f"%{branch_area.strip()}%"))
    if shift_id is not None:
        query = query.filter(
            (Attendance.shift_id == shift_id)
            | ((Attendance.shift_id.is_(None)) & (Employee.shift_id == shift_id))
        )
    if employee_id is not None:
        query = query.filter(Attendance.employee_id == employee_id)
    if status and status.lower() != "all":
        query = query.filter(Attendance.status == status)

    return query.order_by(Attendance.attendance_date.desc(), Attendance.id.desc()).all()


def _build_report_summary(records: list[Attendance]) -> list[AttendanceEmployeeSummaryRow]:
    grouped: dict[int, dict] = {}
    for rec in records:
        emp = rec.employee
        if rec.employee_id not in grouped:
            grouped[rec.employee_id] = {
                "employee_id": rec.employee_id,
                "employee_code": emp.employee_id if emp else str(rec.employee_id),
                "employee_name": emp.name if emp else f"Employee #{rec.employee_id}",
                "department_name": emp.department_name if emp else None,
                "branch_area": emp.branch_area if emp else None,
                "shift_name": rec.shift.shift_name if rec.shift else (emp.shift_name if emp else None),
                "total_days": 0,
                "present_days": 0,
                "late_days": 0,
                "half_days": 0,
                "absent_days": 0,
                "leave_days": 0,
                "total_worked_minutes": 0,
                "total_late_minutes": 0,
                "total_overtime_minutes": 0,
            }
        bucket = grouped[rec.employee_id]
        bucket["total_days"] += 1
        if rec.status == "Present":
            bucket["present_days"] += 1
        elif rec.status == "Late":
            bucket["late_days"] += 1
        elif rec.status == "Half-Day":
            bucket["half_days"] += 1
        elif rec.status == "Absent":
            bucket["absent_days"] += 1
        elif rec.status == "Leave":
            bucket["leave_days"] += 1

        bucket["total_worked_minutes"] += rec.worked_minutes or 0
        bucket["total_late_minutes"] += rec.late_minutes or 0
        bucket["total_overtime_minutes"] += rec.overtime_minutes or 0

    rows = []
    for data in sorted(grouped.values(), key=lambda x: x["employee_code"]):
        rows.append(
            AttendanceEmployeeSummaryRow(
                employee_id=data["employee_id"],
                employee_code=data["employee_code"],
                employee_name=data["employee_name"],
                department_name=data["department_name"],
                branch_area=data["branch_area"],
                shift_name=data["shift_name"],
                total_days=data["total_days"],
                present_days=data["present_days"],
                late_days=data["late_days"],
                half_days=data["half_days"],
                absent_days=data["absent_days"],
                leave_days=data["leave_days"],
                total_worked_hours=round(data["total_worked_minutes"] / 60.0, 2),
                total_late_minutes=data["total_late_minutes"],
                total_overtime_hours=round(data["total_overtime_minutes"] / 60.0, 2),
            )
        )
    return rows


@router.get("/reports/detailed", response_model=AttendanceDetailedReportResponse)
def get_detailed_attendance_report(
    start_date: date | None = None,
    end_date: date | None = None,
    department_id: int | None = None,
    branch_area: str | None = None,
    shift_id: int | None = None,
    employee_id: int | None = None,
    status: str | None = None,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    records = _query_filtered_attendance(
        db,
        start_date=start_date,
        end_date=end_date,
        department_id=department_id,
        branch_area=branch_area,
        shift_id=shift_id,
        employee_id=employee_id,
        status=status,
    )
    return AttendanceDetailedReportResponse(
        start_date=start_date,
        end_date=end_date,
        total_records=len(records),
        summary_rows=_build_report_summary(records),
        records=[AttendanceResponse(**_serialize_attendance(r)) for r in records],
    )


@router.get("/reports/export")
def export_attendance_report(
    format: str = Query("xlsx", pattern="^(csv|xlsx)$"),
    start_date: date | None = None,
    end_date: date | None = None,
    department_id: int | None = None,
    branch_area: str | None = None,
    shift_id: int | None = None,
    employee_id: int | None = None,
    status: str | None = None,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    records = _query_filtered_attendance(
        db,
        start_date=start_date,
        end_date=end_date,
        department_id=department_id,
        branch_area=branch_area,
        shift_id=shift_id,
        employee_id=employee_id,
        status=status,
    )
    summary_rows = _build_report_summary(records)

    if format == "csv":
        out = io.StringIO()
        writer = csv.writer(out)
        writer.writerow([
            "Employee ID",
            "Employee Name",
            "Department",
            "Branch / Area",
            "Shift",
            "Date",
            "Check In",
            "Check Out",
            "Worked Hours",
            "Late (min)",
            "Overtime (min)",
            "Status",
            "Source",
            "Remarks",
        ])
        for rec in records:
            ser = _serialize_attendance(rec)
            writer.writerow([
                ser["employee_code"] or "",
                ser["employee_name"] or "",
                ser["department_name"] or "",
                ser["branch_area"] or "",
                ser["shift_name"] or "",
                ser["attendance_date"].isoformat(),
                ser["check_in"].isoformat() if ser["check_in"] else "",
                ser["check_out"].isoformat() if ser["check_out"] else "",
                round((ser["worked_minutes"] or 0) / 60.0, 2) if ser["worked_minutes"] is not None else "",
                ser["late_minutes"],
                ser["overtime_minutes"],
                ser["status"],
                ser["source"],
                ser["remarks"] or "",
            ])
        csv_bytes = io.BytesIO(out.getvalue().encode("utf-8-sig"))
        return StreamingResponse(
            csv_bytes,
            media_type="text/csv;charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="attendance_report.csv"'},
        )

    wb = Workbook()
    ws_summary = wb.active
    ws_summary.title = "Employee Summary"
    summary_headers = [
        "Employee ID",
        "Employee Name",
        "Department",
        "Branch / Area",
        "Shift",
        "Total Days",
        "Present",
        "Late",
        "Half-Day",
        "Absent",
        "Leave",
        "Worked Hours",
        "Late Minutes",
        "Overtime Hours",
    ]
    ws_summary.append(summary_headers)
    header_fill = PatternFill(start_color="0F766E", end_color="0F766E", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)
    for cell in ws_summary[1]:
        cell.fill = header_fill
        cell.font = header_font
        ws_summary.column_dimensions[cell.column_letter].width = 18

    for row in summary_rows:
        ws_summary.append([
            row.employee_code,
            row.employee_name,
            row.department_name or "",
            row.branch_area or "",
            row.shift_name or "",
            row.total_days,
            row.present_days,
            row.late_days,
            row.half_days,
            row.absent_days,
            row.leave_days,
            row.total_worked_hours,
            row.total_late_minutes,
            row.total_overtime_hours,
        ])

    ws_logs = wb.create_sheet("Daily Attendance Logs")
    ws_logs.append([
        "Employee ID",
        "Employee Name",
        "Department",
        "Branch / Area",
        "Shift",
        "Date",
        "Check In",
        "Check Out",
        "Worked Hours",
        "Late (min)",
        "Overtime (min)",
        "Status",
        "Source",
        "Remarks",
    ])
    for cell in ws_logs[1]:
        cell.fill = header_fill
        cell.font = header_font
        ws_logs.column_dimensions[cell.column_letter].width = 18

    for rec in records:
        ser = _serialize_attendance(rec)
        ws_logs.append([
            ser["employee_code"] or "",
            ser["employee_name"] or "",
            ser["department_name"] or "",
            ser["branch_area"] or "",
            ser["shift_name"] or "",
            ser["attendance_date"].isoformat(),
            ser["check_in"].isoformat() if ser["check_in"] else "",
            ser["check_out"].isoformat() if ser["check_out"] else "",
            round((ser["worked_minutes"] or 0) / 60.0, 2) if ser["worked_minutes"] is not None else "",
            ser["late_minutes"],
            ser["overtime_minutes"],
            ser["status"],
            ser["source"],
            ser["remarks"] or "",
        ])

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="attendance_report.xlsx"'},
    )


# ---------------------------------------------------------------------------
# Daily Attendance CRUD
# ---------------------------------------------------------------------------
@router.post("/", response_model=AttendanceResponse)
def mark_attendance(
    attendance: AttendanceCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_self_or_hr(current_user, attendance.employee_id)
    employee = (
        db.query(Employee)
        .options(joinedload(Employee.shift).joinedload(Shift.timetable))
        .filter(Employee.id == attendance.employee_id)
        .first()
    )

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    existing_record = db.query(Attendance).filter(
        Attendance.employee_id == attendance.employee_id,
        Attendance.attendance_date == attendance.attendance_date,
    ).first()

    if existing_record:
        raise HTTPException(
            status_code=409,
            detail="Attendance already marked for this employee on this date",
        )

    metrics = evaluate_shift_metrics(
        employee=employee,
        check_in=attendance.check_in,
        check_out=attendance.check_out,
        explicit_shift_id=attendance.shift_id,
        requested_status=attendance.status,
        db=db,
        allow_auto_status=(attendance.status == "Present" and attendance.check_in is not None),
    )

    new_attendance = Attendance(
        employee_id=attendance.employee_id,
        attendance_date=attendance.attendance_date,
        status=metrics["status"],
        check_in=attendance.check_in,
        check_out=attendance.check_out,
        shift_id=metrics["shift_id"],
        device_id=attendance.device_id,
        worked_minutes=metrics["worked_minutes"],
        late_minutes=metrics["late_minutes"],
        overtime_minutes=metrics["overtime_minutes"],
        source=attendance.source or ("Self Check-In" if current_user.role == "Employee" else "Manual"),
        remarks=attendance.remarks,
    )

    db.add(new_attendance)
    db.commit()

    loaded = _attendance_query(db).filter(Attendance.id == new_attendance.id).first()
    return _serialize_attendance(loaded)


@router.get("/", response_model=list[AttendanceResponse])
def get_attendance_records(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    rows = (
        _attendance_query(db)
        .order_by(Attendance.attendance_date.desc(), Attendance.id.desc())
        .all()
    )
    return [_serialize_attendance(r) for r in rows]


@router.get("/employee/{employee_id}", response_model=list[AttendanceResponse])
def get_employee_attendance(
    employee_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_self_or_hr(current_user, employee_id)
    employee = db.query(Employee).filter(Employee.id == employee_id).first()
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    rows = (
        _attendance_query(db)
        .filter(Attendance.employee_id == employee_id)
        .order_by(Attendance.attendance_date.desc())
        .all()
    )
    return [_serialize_attendance(r) for r in rows]


@router.get("/summary/{employee_id}")
def get_attendance_summary(
    employee_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_self_or_hr(current_user, employee_id)
    employee = db.query(Employee).filter(Employee.id == employee_id).first()
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    total_present = db.query(Attendance).filter(
        Attendance.employee_id == employee_id,
        Attendance.status.in_(["Present", "Late", "Half-Day"]),
    ).count()

    total_absent = db.query(Attendance).filter(
        Attendance.employee_id == employee_id,
        Attendance.status == "Absent",
    ).count()

    total_leave = db.query(Attendance).filter(
        Attendance.employee_id == employee_id,
        Attendance.status == "Leave",
    ).count()

    total_records = db.query(Attendance).filter(
        Attendance.employee_id == employee_id,
    ).count()

    return {
        "employee_id": employee_id,
        "employee_name": employee.name,
        "total_records": total_records,
        "present_days": total_present,
        "absent_days": total_absent,
        "leave_days": total_leave,
    }


@router.get("/{attendance_id}", response_model=AttendanceResponse)
def get_attendance(
    attendance_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attendance = _attendance_query(db).filter(Attendance.id == attendance_id).first()
    if attendance is None:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    ensure_self_or_hr(current_user, attendance.employee_id)
    return _serialize_attendance(attendance)


@router.put("/{attendance_id}", response_model=AttendanceResponse)
def update_attendance(
    attendance_id: int,
    attendance_data: AttendanceCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attendance = db.query(Attendance).filter(Attendance.id == attendance_id).first()
    if attendance is None:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    ensure_self_or_hr(current_user, attendance.employee_id)
    ensure_self_or_hr(current_user, attendance_data.employee_id)

    employee = (
        db.query(Employee)
        .options(joinedload(Employee.shift).joinedload(Shift.timetable))
        .filter(Employee.id == attendance_data.employee_id)
        .first()
    )
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    duplicate = db.query(Attendance).filter(
        Attendance.employee_id == attendance_data.employee_id,
        Attendance.attendance_date == attendance_data.attendance_date,
        Attendance.id != attendance_id,
    ).first()
    if duplicate:
        raise HTTPException(
            status_code=409,
            detail="Attendance already exists for this employee on this date",
        )

    metrics = evaluate_shift_metrics(
        employee=employee,
        check_in=attendance_data.check_in,
        check_out=attendance_data.check_out,
        explicit_shift_id=attendance_data.shift_id or attendance.shift_id,
        requested_status=attendance_data.status,
        db=db,
        allow_auto_status=False,
    )

    attendance.employee_id = attendance_data.employee_id
    attendance.attendance_date = attendance_data.attendance_date
    attendance.status = metrics["status"]
    attendance.check_in = attendance_data.check_in
    attendance.check_out = attendance_data.check_out
    attendance.shift_id = metrics["shift_id"]
    if attendance_data.device_id is not None:
        attendance.device_id = attendance_data.device_id
    attendance.worked_minutes = metrics["worked_minutes"]
    attendance.late_minutes = metrics["late_minutes"]
    attendance.overtime_minutes = metrics["overtime_minutes"]
    if attendance_data.source:
        attendance.source = attendance_data.source
    attendance.remarks = attendance_data.remarks

    db.commit()
    loaded = _attendance_query(db).filter(Attendance.id == attendance_id).first()
    return _serialize_attendance(loaded)


@router.delete("/{attendance_id}")
def delete_attendance(
    attendance_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    attendance = db.query(Attendance).filter(Attendance.id == attendance_id).first()
    if attendance is None:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    db.delete(attendance)
    db.commit()
    return {"message": "Attendance record deleted successfully"}
