import calendar
import csv
import io
from collections import defaultdict
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from sqlalchemy.orm import Session, joinedload

from backend.database.connection import get_db
from backend.models.attendance import Attendance
from backend.models.department import Department
from backend.models.device import BiometricPunchLog
from backend.models.employee import Employee
from backend.models.organization import Branch
from backend.models.rule import AttendanceRule, Holiday
from backend.models.shift import Shift, Timetable
from backend.routers.user import ensure_self_or_hr, get_current_user, require_roles
from backend.schemas.attendance import (
    AttendanceCreate,
    AttendanceDetailedReportResponse,
    AttendanceEmployeeSummaryRow,
    AttendanceLockRequest,
    AttendanceResponse,
    AttendanceRuleCreate,
    AttendanceRuleResponse,
    BulkShiftAssignRequest,
    HolidayCreate,
    HolidayResponse,
    ManualPunchRequest,
    MonthlyTimesheetDayCell,
    MonthlyTimesheetResponse,
    MonthlyTimesheetTotals,
    ShiftCreate,
    ShiftResponse,
    TimetableCreate,
    TimetableResponse,
)
from backend.services.attendance_calc import (
    check_holiday_weekend_leave,
    evaluate_shift_metrics,
    resolve_applicable_rule,
    resolve_employee_shift,
)


router = APIRouter(
    prefix="/attendance",
    tags=["Attendance"],
)

PRIORITY_RANK_MAP = {
    "Employee": 1,
    "Branch": 2,
    "Department": 3,
    "Default": 4,
}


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
        "early_out_minutes": rec.early_out_minutes or 0,
        "overtime_minutes": rec.overtime_minutes or 0,
        "source": rec.source or ("Manual Punch" if rec.is_manual_punch else "Manual"),
        "is_missed_punch": bool(rec.is_missed_punch),
        "is_manual_punch": bool(rec.is_manual_punch),
        "is_locked": bool(rec.is_locked),
        "locked_at": rec.locked_at,
        "rule_snapshot_json": rec.rule_snapshot_json,
        "remarks": rec.remarks,
        "employee_code": emp.employee_id if emp else None,
        "employee_name": emp.name if emp else None,
        "department_name": emp.department_name if emp else None,
        "branch_area": emp.branch_name if emp else None,
        "shift_name": shift.shift_name if shift else (emp.shift_name if emp else None),
    }


def _attendance_query(db: Session):
    return db.query(Attendance).options(
        joinedload(Attendance.employee).joinedload(Employee.department),
        joinedload(Attendance.employee).joinedload(Employee.branch),
        joinedload(Attendance.employee).joinedload(Employee.shift),
        joinedload(Attendance.shift),
    )


# ---------------------------------------------------------------------------
# Timetables Management (Normal & Flexible)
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
            "timetable_type": data.timetable_type if data.timetable_type in {"Normal", "Flexible"} else "Normal",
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
    tt.timetable_type = data.timetable_type if data.timetable_type in {"Normal", "Flexible"} else "Normal"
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
        "timetable_type": shift.timetable_type,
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
# Attendance Rules & Holidays (Priority: Employee > Branch > Department > Default)
# ---------------------------------------------------------------------------
def _serialize_rule(rule: AttendanceRule) -> dict:
    return {
        "id": rule.id,
        "rule_name": rule.rule_name,
        "scope_type": rule.scope_type,
        "employee_id": rule.employee_id,
        "branch_id": rule.branch_id,
        "department_id": rule.department_id,
        "shift_id": rule.shift_id,
        "shift_start_time": rule.shift_start_time,
        "shift_end_time": rule.shift_end_time,
        "rollover_cutoff_time": rule.rollover_cutoff_time,
        "grace_late_minutes": rule.grace_late_minutes,
        "grace_early_out_minutes": rule.grace_early_out_minutes,
        "full_day_min_hours": float(rule.full_day_min_hours),
        "half_day_min_hours": float(rule.half_day_min_hours),
        "auto_break_minutes": rule.auto_break_minutes,
        "auto_break_after_hours": float(rule.auto_break_after_hours),
        "overtime_threshold_minutes": rule.overtime_threshold_minutes,
        "late_penalty_enabled": rule.late_penalty_enabled,
        "late_penalty_grace_count": rule.late_penalty_grace_count,
        "late_penalty_type": rule.late_penalty_type,
        "late_penalty_value": float(rule.late_penalty_value),
        "flag_missing_punch": rule.flag_missing_punch,
        "weekend_days": rule.weekend_days,
        "is_active": rule.is_active,
        "notes": rule.notes,
        "employee_name": rule.employee.name if rule.employee else None,
        "branch_name": rule.branch.branch_name if rule.branch else None,
        "department_name": rule.department.department_name if rule.department else None,
        "shift_name": rule.shift.shift_name if rule.shift else None,
        "priority_rank": PRIORITY_RANK_MAP.get(rule.scope_type, 4),
    }


def _validate_rule_scope(data: AttendanceRuleCreate, db: Session) -> dict:
    payload = data.model_dump()
    scope = payload["scope_type"]
    if scope not in PRIORITY_RANK_MAP:
        raise HTTPException(status_code=400, detail="scope_type must be Employee, Branch, Department, or Default.")

    if scope == "Employee":
        if not payload.get("employee_id"):
            raise HTTPException(status_code=400, detail="Select an employee for an Employee-level rule.")
        if db.query(Employee).filter(Employee.id == payload["employee_id"]).first() is None:
            raise HTTPException(status_code=404, detail="Target employee not found.")
        payload["branch_id"] = None
        payload["department_id"] = None
    elif scope == "Branch":
        if not payload.get("branch_id"):
            raise HTTPException(status_code=400, detail="Select a branch/area for a Branch-level rule.")
        if db.query(Branch).filter(Branch.id == payload["branch_id"]).first() is None:
            raise HTTPException(status_code=404, detail="Target branch not found.")
        payload["employee_id"] = None
        payload["department_id"] = None
    elif scope == "Department":
        if not payload.get("department_id"):
            raise HTTPException(status_code=400, detail="Select a department for a Department-level rule.")
        if db.query(Department).filter(Department.id == payload["department_id"]).first() is None:
            raise HTTPException(status_code=404, detail="Target department not found.")
        payload["employee_id"] = None
        payload["branch_id"] = None
    else:
        payload["employee_id"] = None
        payload["branch_id"] = None
        payload["department_id"] = None

    if payload.get("half_day_min_hours", 4) > payload.get("full_day_min_hours", 7.5):
        raise HTTPException(status_code=400, detail="Half-day minimum hours cannot exceed full-day minimum hours.")

    payload["rule_name"] = payload["rule_name"].strip()
    if payload.get("notes"):
        payload["notes"] = payload["notes"].strip() or None
    return payload


@router.get("/rules", response_model=list[AttendanceRuleResponse])
def list_attendance_rules(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    rules = (
        db.query(AttendanceRule)
        .options(
            joinedload(AttendanceRule.employee),
            joinedload(AttendanceRule.branch),
            joinedload(AttendanceRule.department),
            joinedload(AttendanceRule.shift),
        )
        .order_by(AttendanceRule.id.desc())
        .all()
    )
    serialized = [_serialize_rule(r) for r in rules]
    serialized.sort(key=lambda item: (item["priority_rank"], -item["id"]))
    return serialized


@router.post("/rules", response_model=AttendanceRuleResponse)
def create_attendance_rule(
    data: AttendanceRuleCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    payload = _validate_rule_scope(data, db)
    rule = AttendanceRule(**payload)
    db.add(rule)
    db.commit()

    loaded = (
        db.query(AttendanceRule)
        .options(
            joinedload(AttendanceRule.employee),
            joinedload(AttendanceRule.branch),
            joinedload(AttendanceRule.department),
            joinedload(AttendanceRule.shift),
        )
        .filter(AttendanceRule.id == rule.id)
        .first()
    )
    return _serialize_rule(loaded)


@router.put("/rules/{rule_id}", response_model=AttendanceRuleResponse)
def update_attendance_rule(
    rule_id: int,
    data: AttendanceRuleCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    rule = db.query(AttendanceRule).filter(AttendanceRule.id == rule_id).first()
    if rule is None:
        raise HTTPException(status_code=404, detail="Attendance rule not found.")

    payload = _validate_rule_scope(data, db)
    for k, v in payload.items():
        setattr(rule, k, v)
    db.commit()

    loaded = (
        db.query(AttendanceRule)
        .options(
            joinedload(AttendanceRule.employee),
            joinedload(AttendanceRule.branch),
            joinedload(AttendanceRule.department),
            joinedload(AttendanceRule.shift),
        )
        .filter(AttendanceRule.id == rule_id)
        .first()
    )
    return _serialize_rule(loaded)


@router.delete("/rules/{rule_id}")
def delete_attendance_rule(
    rule_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    rule = db.query(AttendanceRule).filter(AttendanceRule.id == rule_id).first()
    if rule is None:
        raise HTTPException(status_code=404, detail="Attendance rule not found.")
    db.delete(rule)
    db.commit()
    return {"message": "Attendance rule deleted successfully"}


# Holidays CRUD
@router.get("/holidays", response_model=list[HolidayResponse])
def list_holidays(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.query(Holiday).options(joinedload(Holiday.branch)).order_by(Holiday.holiday_date.asc()).all()
    return [
        {
            "id": h.id,
            "holiday_date": h.holiday_date,
            "holiday_name": h.holiday_name,
            "branch_id": h.branch_id,
            "description": h.description,
            "branch_name": h.branch.branch_name if h.branch else "All Branches",
        }
        for h in rows
    ]


@router.post("/holidays", response_model=HolidayResponse)
def create_holiday(
    data: HolidayCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    if data.branch_id is not None and db.query(Branch).filter(Branch.id == data.branch_id).first() is None:
        raise HTTPException(status_code=404, detail="Branch not found.")

    holiday = Holiday(
        holiday_date=data.holiday_date,
        holiday_name=data.holiday_name.strip(),
        branch_id=data.branch_id,
        description=data.description.strip() if data.description else None,
    )
    db.add(holiday)
    db.commit()
    loaded = db.query(Holiday).options(joinedload(Holiday.branch)).filter(Holiday.id == holiday.id).first()
    return {
        "id": loaded.id,
        "holiday_date": loaded.holiday_date,
        "holiday_name": loaded.holiday_name,
        "branch_id": loaded.branch_id,
        "description": loaded.description,
        "branch_name": loaded.branch.branch_name if loaded.branch else "All Branches",
    }


@router.delete("/holidays/{holiday_id}")
def delete_holiday(
    holiday_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    holiday = db.query(Holiday).filter(Holiday.id == holiday_id).first()
    if holiday is None:
        raise HTTPException(status_code=404, detail="Holiday not found.")
    db.delete(holiday)
    db.commit()
    return {"message": "Holiday deleted successfully"}


# ---------------------------------------------------------------------------
# Manual Punch, Period Locking & Safe Rule Recalculation
# ---------------------------------------------------------------------------
@router.post("/manual-punch", response_model=AttendanceResponse)
def record_manual_punch(
    data: ManualPunchRequest,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    """Record or update an employee punch manually and flag it clearly as Manual Punch for reports."""
    employee = (
        db.query(Employee)
        .options(joinedload(Employee.shift).joinedload(Shift.timetable))
        .filter(Employee.id == data.employee_id)
        .first()
    )
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found.")

    if data.check_in is None and data.check_out is None:
        raise HTTPException(status_code=400, detail="Provide at least Check-In or Check-Out time.")

    existing = (
        db.query(Attendance)
        .filter(
            Attendance.employee_id == data.employee_id,
            Attendance.attendance_date == data.attendance_date,
        )
        .first()
    )
    if existing and existing.is_locked:
        raise HTTPException(
            status_code=409,
            detail="Attendance record for this date is locked for closed payroll and cannot be modified.",
        )

    eff_in = data.check_in or (existing.check_in if existing else None)
    eff_out = data.check_out or (existing.check_out if existing else None)

    metrics = evaluate_shift_metrics(
        employee=employee,
        check_in=eff_in,
        check_out=eff_out,
        explicit_shift_id=data.shift_id or (existing.shift_id if existing else None),
        requested_status="Present",
        db=db,
        allow_auto_status=True,
        attendance_date=data.attendance_date,
    )

    note = data.remarks.strip() if data.remarks else f"Manual punch entered by {current_user.username}"
    if existing:
        existing.check_in = eff_in
        existing.check_out = eff_out
        existing.status = metrics["status"]
        existing.shift_id = metrics["shift_id"]
        existing.worked_minutes = metrics["worked_minutes"]
        existing.late_minutes = metrics["late_minutes"]
        existing.early_out_minutes = metrics["early_out_minutes"]
        existing.overtime_minutes = metrics["overtime_minutes"]
        existing.is_missed_punch = metrics["is_missed_punch"]
        existing.is_manual_punch = True
        existing.source = "Manual Punch"
        existing.rule_snapshot_json = metrics["rule_snapshot_json"]
        existing.remarks = note
        target_id = existing.id
    else:
        rec = Attendance(
            employee_id=data.employee_id,
            attendance_date=data.attendance_date,
            status=metrics["status"],
            check_in=eff_in,
            check_out=eff_out,
            shift_id=metrics["shift_id"],
            worked_minutes=metrics["worked_minutes"],
            late_minutes=metrics["late_minutes"],
            early_out_minutes=metrics["early_out_minutes"],
            overtime_minutes=metrics["overtime_minutes"],
            source="Manual Punch",
            is_missed_punch=metrics["is_missed_punch"],
            is_manual_punch=True,
            is_locked=False,
            rule_snapshot_json=metrics["rule_snapshot_json"],
            remarks=note,
        )
        db.add(rec)
        db.flush()
        target_id = rec.id

    db.commit()
    loaded = _attendance_query(db).filter(Attendance.id == target_id).first()
    return _serialize_attendance(loaded)


def _filter_period_attendance_query(req: AttendanceLockRequest, db: Session):
    query = db.query(Attendance).join(Employee, Attendance.employee_id == Employee.id).filter(
        Attendance.attendance_date >= req.start_date,
        Attendance.attendance_date <= req.end_date,
    )
    if req.department_id is not None:
        query = query.filter(Employee.department_id == req.department_id)
    if req.branch_area:
        query = query.filter(Employee.branch_area.ilike(f"%{req.branch_area.strip()}%"))
    return query


@router.post("/lock")
def lock_attendance_period(
    req: AttendanceLockRequest,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    """Lock daily attendance snapshots so future rule/shift edits do not alter closed payroll."""
    records = _filter_period_attendance_query(req, db).all()
    now = datetime.now(timezone.utc)
    locked_count = 0
    for rec in records:
        if not rec.is_locked:
            rec.is_locked = True
            rec.locked_at = now
            locked_count += 1
    db.commit()
    return {
        "locked_count": locked_count,
        "total_matched": len(records),
        "message": f"Locked {locked_count} attendance snapshot records for payroll protection.",
    }


@router.post("/unlock")
def unlock_attendance_period(
    req: AttendanceLockRequest,
    current_user=Depends(require_roles("Admin")),
    db: Session = Depends(get_db),
):
    records = _filter_period_attendance_query(req, db).all()
    unlocked_count = 0
    for rec in records:
        if rec.is_locked:
            rec.is_locked = False
            rec.locked_at = None
            unlocked_count += 1
    db.commit()
    return {
        "unlocked_count": unlocked_count,
        "message": f"Unlocked {unlocked_count} attendance records.",
    }


@router.post("/recalculate")
def recalculate_unlocked_attendance(
    req: AttendanceLockRequest,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    """Re-evaluate unlocked records under current Attendance Rules while leaving locked payroll snapshots untouched."""
    records = (
        db.query(Attendance)
        .options(joinedload(Attendance.employee).joinedload(Employee.shift).joinedload(Shift.timetable))
        .join(Employee, Attendance.employee_id == Employee.id)
        .filter(
            Attendance.attendance_date >= req.start_date,
            Attendance.attendance_date <= req.end_date,
        )
    )
    if req.department_id is not None:
        records = records.filter(Employee.department_id == req.department_id)
    if req.branch_area:
        records = records.filter(Employee.branch_area.ilike(f"%{req.branch_area.strip()}%"))

    all_rows = records.all()
    recalculated = 0
    skipped_locked = 0

    for rec in all_rows:
        if rec.is_locked:
            skipped_locked += 1
            continue
        metrics = evaluate_shift_metrics(
            employee=rec.employee,
            check_in=rec.check_in,
            check_out=rec.check_out,
            explicit_shift_id=rec.shift_id,
            requested_status=rec.status,
            db=db,
            allow_auto_status=True,
            attendance_date=rec.attendance_date,
        )
        rec.shift_id = metrics["shift_id"]
        rec.status = metrics["status"]
        rec.worked_minutes = metrics["worked_minutes"]
        rec.late_minutes = metrics["late_minutes"]
        rec.early_out_minutes = metrics["early_out_minutes"]
        rec.overtime_minutes = metrics["overtime_minutes"]
        rec.is_missed_punch = metrics["is_missed_punch"]
        rec.rule_snapshot_json = metrics["rule_snapshot_json"]
        recalculated += 1

    db.commit()
    return {
        "recalculated_count": recalculated,
        "skipped_locked_count": skipped_locked,
        "message": f"Recalculated {recalculated} unlocked records ({skipped_locked} locked snapshots preserved).",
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
                "branch_area": emp.branch_name if emp else None,
                "shift_name": rec.shift.shift_name if rec.shift else (emp.shift_name if emp else None),
                "total_days": 0,
                "present_days": 0,
                "late_days": 0,
                "half_days": 0,
                "absent_days": 0,
                "leave_days": 0,
                "missed_punch_days": 0,
                "manual_punch_days": 0,
                "total_worked_minutes": 0,
                "total_late_minutes": 0,
                "total_early_out_minutes": 0,
                "total_overtime_minutes": 0,
            }
        bucket = grouped[rec.employee_id]
        bucket["total_days"] += 1
        if rec.status == "Present":
            bucket["present_days"] += 1
        elif rec.status == "Late":
            bucket["late_days"] += 1
        elif rec.status in {"Half-Day", "Half Day"}:
            bucket["half_days"] += 1
        elif rec.status == "Absent":
            bucket["absent_days"] += 1
        elif rec.status == "Leave":
            bucket["leave_days"] += 1
        elif rec.status == "Missed Punch":
            bucket["missed_punch_days"] += 1

        if rec.is_manual_punch or rec.source == "Manual Punch":
            bucket["manual_punch_days"] += 1

        bucket["total_worked_minutes"] += rec.worked_minutes or 0
        bucket["total_late_minutes"] += rec.late_minutes or 0
        bucket["total_early_out_minutes"] += rec.early_out_minutes or 0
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
                missed_punch_days=data["missed_punch_days"],
                manual_punch_days=data["manual_punch_days"],
                total_worked_hours=round(data["total_worked_minutes"] / 60.0, 2),
                total_late_minutes=data["total_late_minutes"],
                total_early_out_minutes=data["total_early_out_minutes"],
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
            "Early Out (min)",
            "Overtime (min)",
            "Status",
            "Source",
            "Manual Punch",
            "Snapshot Locked",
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
                ser["early_out_minutes"],
                ser["overtime_minutes"],
                ser["status"],
                ser["source"],
                "Manual Punch" if ser["is_manual_punch"] else "No",
                "Locked" if ser["is_locked"] else "Unlocked",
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
        "Missed Punch",
        "Manual Punches",
        "Worked Hours",
        "Late Minutes",
        "Early Out (min)",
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
            row.missed_punch_days,
            row.manual_punch_days,
            row.total_worked_hours,
            row.total_late_minutes,
            row.total_early_out_minutes,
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
        "Early Out (min)",
        "Overtime (min)",
        "Status",
        "Source",
        "Manual Punch Indicator",
        "Snapshot Locked",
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
            ser["early_out_minutes"],
            ser["overtime_minutes"],
            ser["status"],
            ser["source"],
            "MANUAL ENTRY" if ser["is_manual_punch"] else "Device / Auto",
            "Locked" if ser["is_locked"] else "Unlocked",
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


def _minutes_to_hhmm(minutes: int | None, show_zero: bool = False) -> str | None:
    if minutes is None:
        return "0:00" if show_zero else None
    if minutes <= 0 and not show_zero:
        return None
    hrs = minutes // 60
    rem = minutes % 60
    return f"{hrs}:{rem:02d}"


STATUS_CODE_MAP = {
    "Present": "P",
    "Late": "LT",
    "Missed Punch": "MP",
    "Absent": "A",
    "Half-Day": "HD",
    "Half Day": "HD",
    "Leave": "L",
    "Weekend": "W",
    "Holiday": "H",
}


def _build_monthly_timesheet_data(
    employee_id: int,
    month: int,
    year: int,
    username: str,
    db: Session,
) -> MonthlyTimesheetResponse:
    employee = (
        db.query(Employee)
        .options(
            joinedload(Employee.department),
            joinedload(Employee.position),
            joinedload(Employee.branch),
            joinedload(Employee.shift).joinedload(Shift.timetable),
        )
        .filter(Employee.id == employee_id)
        .first()
    )
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found.")

    days_in_month = calendar.monthrange(year, month)[1]
    period_start = date(year, month, 1)
    period_end = date(year, month, days_in_month)
    today = date.today()

    att_rows = (
        db.query(Attendance)
        .filter(
            Attendance.employee_id == employee_id,
            Attendance.attendance_date >= period_start,
            Attendance.attendance_date <= period_end,
        )
        .all()
    )
    att_by_date = {row.attendance_date: row for row in att_rows}

    break_punches = (
        db.query(BiometricPunchLog)
        .filter(
            BiometricPunchLog.employee_id == employee_id,
            BiometricPunchLog.punch_time >= datetime.combine(period_start, datetime.min.time()),
            BiometricPunchLog.punch_time <= datetime.combine(period_end, datetime.max.time()),
            BiometricPunchLog.punch_state.in_(["Break Out", "Break In"]),
        )
        .order_by(BiometricPunchLog.punch_time.asc())
        .all()
    )
    breaks_by_date: dict[date, dict[str, str]] = defaultdict(dict)
    for bp in break_punches:
        d_key = bp.punch_time.date()
        hm = bp.punch_time.strftime("%H:%M")
        if bp.punch_state == "Break Out" and "break_out" not in breaks_by_date[d_key]:
            breaks_by_date[d_key]["break_out"] = hm
        elif bp.punch_state == "Break In":
            breaks_by_date[d_key]["break_in"] = hm

    shift = resolve_employee_shift(employee, None, db)
    rule = resolve_applicable_rule(employee, db)

    days_cells: list[MonthlyTimesheetDayCell] = []
    present_days = 0
    day_off_days = 0
    holiday_days = 0
    absent_days = 0
    leave_days = 0
    late_days = 0
    half_days = 0
    missing_punches = 0
    manual_punches = 0

    total_worked_mins = 0
    total_late_mins = 0
    total_early_mins = 0
    total_ot_mins = 0
    any_locked = False

    for day_num in range(1, days_in_month + 1):
        cur_date = date(year, month, day_num)
        weekday = cur_date.strftime("%a")
        rec = att_by_date.get(cur_date)
        br_info = breaks_by_date.get(cur_date, {})

        if rec:
            if rec.is_locked:
                any_locked = True
            code = STATUS_CODE_MAP.get(rec.status, rec.status[:2].upper())
            label = rec.status
            worked_min = rec.worked_minutes or 0
            late_min = rec.late_minutes or 0
            early_min = rec.early_out_minutes or 0
            ot_min = rec.overtime_minutes or 0

            if code in {"P", "LT", "MP", "HD"}:
                present_days += 1
            if code == "LT":
                late_days += 1
            elif code == "MP":
                missing_punches += 1
            elif code == "HD":
                half_days += 1
            elif code == "A":
                absent_days += 1
            elif code == "L":
                leave_days += 1
            elif code == "W":
                day_off_days += 1
            elif code == "H":
                holiday_days += 1

            if rec.is_manual_punch or rec.source == "Manual Punch":
                manual_punches += 1

            total_worked_mins += worked_min
            total_late_mins += late_min
            total_early_mins += early_min
            total_ot_mins += ot_min

            days_cells.append(
                MonthlyTimesheetDayCell(
                    day=day_num,
                    date=cur_date,
                    weekday=weekday,
                    check_in=rec.check_in.strftime("%H:%M") if rec.check_in else None,
                    break_out=br_info.get("break_out"),
                    break_in=br_info.get("break_in"),
                    check_out=rec.check_out.strftime("%H:%M") if rec.check_out else None,
                    worked_hhmm=_minutes_to_hhmm(rec.worked_minutes),
                    late_hhmm=_minutes_to_hhmm(rec.late_minutes),
                    early_out_hhmm=_minutes_to_hhmm(rec.early_out_minutes),
                    overtime_hhmm=_minutes_to_hhmm(rec.overtime_minutes),
                    status_code=code,
                    status_label=label,
                    is_manual_punch=bool(rec.is_manual_punch or rec.source == "Manual Punch"),
                    is_locked=bool(rec.is_locked),
                )
            )
        else:
            cal_status = check_holiday_weekend_leave(employee, cur_date, shift, rule, db)
            code = ""
            label = ""
            if cal_status == "Holiday":
                code, label = "H", "Holiday"
                holiday_days += 1
            elif cal_status == "Leave":
                code, label = "L", "Leave"
                leave_days += 1
            elif cal_status == "Weekend":
                code, label = "W", "Day off"
                day_off_days += 1
            elif cur_date < today:
                # Past working day with no punch
                code, label = "A", "Absent"
                absent_days += 1

            days_cells.append(
                MonthlyTimesheetDayCell(
                    day=day_num,
                    date=cur_date,
                    weekday=weekday,
                    status_code=code,
                    status_label=label,
                )
            )

    if any_locked and len(att_rows) > 0:
        month_status = "Month locked"
    elif period_end < today:
        month_status = "Month completed"
    else:
        month_status = "Month running"

    tt = shift.timetable if shift else None
    if shift and tt:
        tt_label = f"{shift.shift_name} {tt.check_in_time.strftime('%H:%M')}-{tt.check_out_time.strftime('%H:%M')}, {tt.timetable_type} Timetable"
    elif shift:
        tt_label = shift.shift_name
    else:
        tt_label = "Standard Shift (09:00-18:00)"

    return MonthlyTimesheetResponse(
        document_ref=f"ATT-{year}{month:02d}-{employee.employee_id}",
        month=month,
        year=year,
        month_label=f"{calendar.month_name[month]} {year} ({days_in_month} days)",
        calendar_days=days_in_month,
        period_start=period_start,
        period_end=period_end,
        month_status=month_status,
        generated_at=datetime.now(),
        generated_by=username,
        employee_pk=employee.id,
        employee_code=employee.employee_id,
        employee_name=employee.name,
        designation=employee.position_name,
        department_name=employee.department_name,
        branch_name=employee.branch_name,
        national_id=employee.national_id,
        timetable_label=tt_label,
        days=days_cells,
        totals=MonthlyTimesheetTotals(
            present_days=present_days,
            day_off_days=day_off_days,
            holiday_days=holiday_days,
            absent_days=absent_days,
            leave_days=leave_days,
            late_days=late_days,
            half_days=half_days,
            missing_punches=missing_punches,
            manual_punches=manual_punches,
            total_worked_hhmm=_minutes_to_hhmm(total_worked_mins, show_zero=True) or "0:00",
            total_late_hhmm=_minutes_to_hhmm(total_late_mins, show_zero=True) or "0:00",
            total_early_out_hhmm=_minutes_to_hhmm(total_early_mins, show_zero=True) or "0:00",
            total_overtime_hhmm=_minutes_to_hhmm(total_ot_mins, show_zero=True) or "0:00",
        ),
    )


@router.get("/reports/monthly-timesheet", response_model=MonthlyTimesheetResponse)
def get_monthly_timesheet(
    employee_id: int,
    month: int = Query(..., ge=1, le=12),
    year: int = Query(..., ge=2000, le=2100),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_self_or_hr(current_user, employee_id)
    return _build_monthly_timesheet_data(
        employee_id=employee_id,
        month=month,
        year=year,
        username=current_user.username,
        db=db,
    )


@router.get("/reports/monthly-timesheet/export")
def export_monthly_timesheet_excel(
    employee_id: int,
    month: int = Query(..., ge=1, le=12),
    year: int = Query(..., ge=2000, le=2100),
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_self_or_hr(current_user, employee_id)
    ts = _build_monthly_timesheet_data(
        employee_id=employee_id,
        month=month,
        year=year,
        username=current_user.username,
        db=db,
    )

    wb = Workbook()
    ws = wb.active
    ws.title = "Monthly Timesheet"
    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 1

    ws.append(["Monthly Timesheet", ts.month_label, "", "Ref:", ts.document_ref, "Status:", ts.month_status])
    ws.append([
        "Employee:",
        f"{ts.employee_name} ({ts.employee_code})",
        "Designation:",
        ts.designation or "—",
        "Department:",
        ts.department_name or "—",
        "Branch:",
        ts.branch_name or "—",
    ])
    ws.append(["National / ID No:", ts.national_id or "—", "Timetable:", ts.timetable_label or "—"])
    ws.append([])

    ws.append(["Date"] + [d.day for d in ts.days])
    ws.append(["Day"] + [d.weekday for d in ts.days])
    ws.append(["Check in"] + [f"{d.check_in}*" if (d.check_in and d.is_manual_punch) else (d.check_in or "-") for d in ts.days])
    ws.append(["Break out"] + [d.break_out or "-" for d in ts.days])
    ws.append(["Break in"] + [d.break_in or "-" for d in ts.days])
    ws.append(["Check out"] + [d.check_out or "-" for d in ts.days])
    ws.append(["Worked"] + [d.worked_hhmm or "-" for d in ts.days])
    ws.append(["Late"] + [d.late_hhmm or "-" for d in ts.days])
    ws.append(["Left early"] + [d.early_out_hhmm or "-" for d in ts.days])
    ws.append(["Overtime"] + [d.overtime_hhmm or "-" for d in ts.days])
    ws.append(["Status"] + [d.status_code or "-" for d in ts.days])
    ws.append([])
    ws.append([
        "Present", ts.totals.present_days,
        "Day off", ts.totals.day_off_days,
        "Holiday", ts.totals.holiday_days,
        "Absent", ts.totals.absent_days,
        "Leave", ts.totals.leave_days,
        "Late days", ts.totals.late_days,
        "Missing punches", ts.totals.missing_punches,
        "Manual punches", ts.totals.manual_punches,
    ])
    ws.append([
        "Total worked", ts.totals.total_worked_hhmm,
        "Total late", ts.totals.total_late_hhmm,
        "Total left early", ts.totals.total_early_out_hhmm,
        "Total overtime", ts.totals.total_overtime_hhmm,
    ])

    header_fill = PatternFill(start_color="0F766E", end_color="0F766E", fill_type="solid")
    for cell in ws[5]:
        cell.fill = header_fill
        cell.font = Font(color="FFFFFF", bold=True)

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="monthly_timesheet_{year}{month:02d}_{ts.employee_code}.xlsx"'},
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

    is_manual = bool(
        attendance.is_manual_punch
        or (current_user.role in ["Admin", "HR"] and (attendance.source or "Manual") in {"Manual", "Manual Punch"})
    )

    metrics = evaluate_shift_metrics(
        employee=employee,
        check_in=attendance.check_in,
        check_out=attendance.check_out,
        explicit_shift_id=attendance.shift_id,
        requested_status=attendance.status,
        db=db,
        allow_auto_status=(attendance.status == "Present" and attendance.check_in is not None),
        attendance_date=attendance.attendance_date,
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
        early_out_minutes=metrics["early_out_minutes"],
        overtime_minutes=metrics["overtime_minutes"],
        source=attendance.source or ("Self Check-In" if current_user.role == "Employee" else "Manual Punch"),
        is_missed_punch=metrics["is_missed_punch"],
        is_manual_punch=is_manual,
        rule_snapshot_json=metrics["rule_snapshot_json"],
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
        Attendance.status.in_(["Present", "Late", "Half-Day", "Half Day"]),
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

    if attendance.is_locked:
        raise HTTPException(
            status_code=409,
            detail="This attendance snapshot is locked for closed payroll and cannot be edited.",
        )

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
        attendance_date=attendance_data.attendance_date,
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
    attendance.early_out_minutes = metrics["early_out_minutes"]
    attendance.overtime_minutes = metrics["overtime_minutes"]
    attendance.is_missed_punch = metrics["is_missed_punch"]
    attendance.rule_snapshot_json = metrics["rule_snapshot_json"]
    if attendance_data.source:
        attendance.source = attendance_data.source
    if attendance_data.is_manual_punch:
        attendance.is_manual_punch = True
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

    if attendance.is_locked:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete a locked attendance snapshot tied to closed payroll.",
        )

    db.delete(attendance)
    db.commit()
    return {"message": "Attendance record deleted successfully"}
