
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.employee import Employee
from backend.models.department import Department
from backend.routers.user import require_roles


router = APIRouter(
    prefix="/dashboard",
    tags=["Dashboard"]
)


# API 1: Get Dashboard Statistics
@router.get("/statistics")
def get_dashboard_statistics(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    total_employees = db.query(Employee).count()

    total_departments = db.query(Department).count()

    employees_assigned = db.query(Employee).filter(
        Employee.department_id.isnot(None)
    ).count()

    employees_unassigned = db.query(Employee).filter(
        Employee.department_id.is_(None)
    ).count()

    return {
        "total_employees": total_employees,
        "total_departments": total_departments,
        "employees_assigned": employees_assigned,
        "employees_unassigned": employees_unassigned
    }
