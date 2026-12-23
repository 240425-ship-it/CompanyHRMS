
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.department import Department
from backend.models.employee import Employee
from backend.routers.user import get_current_user, require_roles
from backend.schemas.department import DepartmentCreate, DepartmentResponse
from backend.schemas.employee import EmployeeResponse


router = APIRouter(
    prefix="/departments",
    tags=["Departments"]
)


# API 1: Create Department
@router.post("/", response_model=DepartmentResponse)
def create_department(
    department: DepartmentCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    new_department = Department(**department.model_dump())

    db.add(new_department)
    db.commit()
    db.refresh(new_department)

    return new_department


# API 2: Get All Departments
@router.get("/", response_model=list[DepartmentResponse])
def get_departments(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    departments = db.query(Department).all()

    for department in departments:
        department.employee_count = db.query(Employee).filter(
            Employee.department_id == department.id
        ).count()

    return departments


# API 3: Get Department by ID
@router.get("/{department_id}", response_model=DepartmentResponse)
def get_department(
    department_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    department = db.query(Department).filter(
        Department.id == department_id
    ).first()

    if department is None:
        raise HTTPException(
            status_code=404,
            detail="Department not found"
        )

    department.employee_count = db.query(Employee).filter(
        Employee.department_id == department.id
    ).count()

    return department


# API 4: Get Employees in a Department
@router.get(
    "/{department_id}/employees",
    response_model=list[EmployeeResponse]
)
def get_department_employees(
    department_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    department = db.query(Department).filter(
        Department.id == department_id
    ).first()

    if department is None:
        raise HTTPException(
            status_code=404,
            detail="Department not found"
        )

    return db.query(Employee).filter(
        Employee.department_id == department_id
    ).all()


# API 5: Update Department
@router.put("/{department_id}", response_model=DepartmentResponse)
def update_department(
    department_id: int,
    department_data: DepartmentCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    department = db.query(Department).filter(
        Department.id == department_id
    ).first()

    if department is None:
        raise HTTPException(
            status_code=404,
            detail="Department not found"
        )

    for key, value in department_data.model_dump().items():
        setattr(department, key, value)

    db.commit()
    db.refresh(department)

    department.employee_count = db.query(Employee).filter(
        Employee.department_id == department.id
    ).count()

    return department


# API 6: Delete Department
@router.delete("/{department_id}")
def delete_department(
    department_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    department = db.query(Department).filter(
        Department.id == department_id
    ).first()

    if department is None:
        raise HTTPException(
            status_code=404,
            detail="Department not found"
        )

    db.query(Employee).filter(
        Employee.department_id == department_id
    ).update({"department_id": None})

    db.delete(department)
    db.commit()

    return {
        "message": "Department deleted successfully"
    }
