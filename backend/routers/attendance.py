
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.attendance import Attendance
from backend.models.employee import Employee
from backend.routers.user import ensure_self_or_hr, get_current_user, require_roles
from backend.schemas.attendance import (
    AttendanceCreate,
    AttendanceResponse
)


router = APIRouter(
    prefix="/attendance",
    tags=["Attendance"]
)


# API 1: Mark Employee Attendance
@router.post("/", response_model=AttendanceResponse)
def mark_attendance(
    attendance: AttendanceCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    ensure_self_or_hr(current_user, attendance.employee_id)
    employee = db.query(Employee).filter(
        Employee.id == attendance.employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found"
        )

    existing_record = db.query(Attendance).filter(
        Attendance.employee_id == attendance.employee_id,
        Attendance.attendance_date == attendance.attendance_date
    ).first()

    if existing_record:
        raise HTTPException(
            status_code=409,
            detail="Attendance already marked for this employee on this date"
        )

    new_attendance = Attendance(**attendance.model_dump())

    db.add(new_attendance)
    db.commit()
    db.refresh(new_attendance)

    return new_attendance


# API 2: Get All Attendance Records
@router.get("/", response_model=list[AttendanceResponse])
def get_attendance_records(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    return (
        db.query(Attendance)
        .order_by(Attendance.attendance_date.desc(), Attendance.id.desc())
        .all()
    )


# API 3: Get Attendance by Record ID
@router.get("/{attendance_id}", response_model=AttendanceResponse)
def get_attendance(
    attendance_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    attendance = db.query(Attendance).filter(
        Attendance.id == attendance_id
    ).first()

    if attendance is None:
        raise HTTPException(
            status_code=404,
            detail="Attendance record not found"
        )

    ensure_self_or_hr(current_user, attendance.employee_id)
    return attendance


# API 4: Get Employee Attendance History
@router.get(
    "/employee/{employee_id}",
    response_model=list[AttendanceResponse]
)
def get_employee_attendance(
    employee_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    ensure_self_or_hr(current_user, employee_id)
    employee = db.query(Employee).filter(
        Employee.id == employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found"
        )

    return db.query(Attendance).filter(
        Attendance.employee_id == employee_id
    ).order_by(Attendance.attendance_date.desc()).all()


# API 5: Attendance Summary
@router.get("/summary/{employee_id}")
def get_attendance_summary(
    employee_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    ensure_self_or_hr(current_user, employee_id)
    employee = db.query(Employee).filter(
        Employee.id == employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found"
        )

    total_present = db.query(Attendance).filter(
        Attendance.employee_id == employee_id,
        Attendance.status == "Present"
    ).count()

    total_absent = db.query(Attendance).filter(
        Attendance.employee_id == employee_id,
        Attendance.status == "Absent"
    ).count()

    total_leave = db.query(Attendance).filter(
        Attendance.employee_id == employee_id,
        Attendance.status == "Leave"
    ).count()

    total_records = db.query(Attendance).filter(
        Attendance.employee_id == employee_id
    ).count()

    return {
        "employee_id": employee_id,
        "employee_name": employee.name,
        "total_records": total_records,
        "present_days": total_present,
        "absent_days": total_absent,
        "leave_days": total_leave
    }


# API 6: Update Attendance
@router.put("/{attendance_id}", response_model=AttendanceResponse)
def update_attendance(
    attendance_id: int,
    attendance_data: AttendanceCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    attendance = db.query(Attendance).filter(
        Attendance.id == attendance_id
    ).first()

    if attendance is None:
        raise HTTPException(
            status_code=404,
            detail="Attendance record not found"
        )

    ensure_self_or_hr(current_user, attendance.employee_id)
    ensure_self_or_hr(current_user, attendance_data.employee_id)

    employee = db.query(Employee).filter(
        Employee.id == attendance_data.employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found"
        )

    duplicate = db.query(Attendance).filter(
        Attendance.employee_id == attendance_data.employee_id,
        Attendance.attendance_date == attendance_data.attendance_date,
        Attendance.id != attendance_id
    ).first()

    if duplicate:
        raise HTTPException(
            status_code=409,
            detail="Attendance already exists for this employee on this date"
        )

    for key, value in attendance_data.model_dump().items():
        setattr(attendance, key, value)

    db.commit()
    db.refresh(attendance)

    return attendance


# API 7: Delete Attendance
@router.delete("/{attendance_id}")
def delete_attendance(
    attendance_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    attendance = db.query(Attendance).filter(
        Attendance.id == attendance_id
    ).first()

    if attendance is None:
        raise HTTPException(
            status_code=404,
            detail="Attendance record not found"
        )

    db.delete(attendance)
    db.commit()

    return {
        "message": "Attendance record deleted successfully"
    }
