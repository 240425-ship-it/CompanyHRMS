
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from backend.database.connection import get_db

from backend.models.employee import Employee
from backend.models.department import Department
from backend.models.payroll import Payroll
from backend.models.attendance import Attendance
from backend.models.leave import Leave

from backend.routers.user import require_roles


router = APIRouter(
    prefix="/reports",
    tags=["Reports & Analytics"]
)


# API 1: Total Employee Report
@router.get("/employees")
def employee_report(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    return {
        "total_employees": db.query(Employee).count()
    }


# API 2: Department-wise Employee Report
@router.get("/department-employees")
def department_employee_report(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    results = (
        db.query(
            Department.department_name,
            func.count(Employee.id).label("employee_count")
        )
        .outerjoin(
            Employee,
            Employee.department_id == Department.id
        )
        .group_by(
            Department.id,
            Department.department_name
        )
        .all()
    )

    return [
        {
            "department": name,
            "employee_count": count
        }
        for name, count in results
    ]


# API 3: Payroll Report
@router.get("/payroll")
def payroll_report(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    total_payroll = db.query(
        func.coalesce(func.sum(Payroll.net_salary), 0)
    ).scalar()

    paid_count = db.query(Payroll).filter(
        Payroll.payment_status == "Paid"
    ).count()

    pending_count = db.query(Payroll).filter(
        Payroll.payment_status == "Pending"
    ).count()

    return {
        "total_payroll_amount": float(total_payroll),
        "paid_payroll_count": paid_count,
        "pending_payroll_count": pending_count
    }


# API 4: Attendance Report
@router.get("/attendance")
def attendance_report(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    results = (
        db.query(
            Attendance.status,
            func.count(Attendance.id)
        )
        .group_by(Attendance.status)
        .all()
    )

    return {
        "attendance_summary": [
            {
                "status": status,
                "count": count
            }
            for status, count in results
        ]
    }


# API 5: Leave Report
@router.get("/leaves")
def leave_report(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    results = (
        db.query(
            Leave.status,
            func.count(Leave.id)
        )
        .group_by(Leave.status)
        .all()
    )

    return {
        "leave_summary": [
            {
                "status": status,
                "count": count
            }
            for status, count in results
        ]
    }
