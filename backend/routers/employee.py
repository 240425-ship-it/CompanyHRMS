
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.employee import Employee
from backend.models.department import Department
from backend.schemas.employee import EmployeeCreate, EmployeeResponse


router = APIRouter(
    prefix="/employees",
    tags=["Employees"]
)


# Check for duplicate employee details
def check_duplicate_employee(
    employee_data,
    db: Session,
    exclude_id: int | None = None
):
    unique_fields = [
        ("employee_id", "Employee ID"),
        ("email_address", "Email address"),
        ("national_id", "National ID"),
        ("passport_number", "Passport number")
    ]

    for field, label in unique_fields:
        value = getattr(employee_data, field)

        query = db.query(Employee).filter(
            getattr(Employee, field) == value
        )

        if exclude_id is not None:
            query = query.filter(Employee.id != exclude_id)

        if query.first():
            raise HTTPException(
                status_code=409,
                detail=f"{label} already exists"
            )


# API 1: Create Employee
@router.post("/", response_model=EmployeeResponse)
def create_employee(
    employee: EmployeeCreate,
    db: Session = Depends(get_db)
):
    if employee.department_id is not None:
        department = db.query(Department).filter(
            Department.id == employee.department_id
        ).first()

        if department is None:
            raise HTTPException(
                status_code=404,
                detail="Department not found"
            )

    check_duplicate_employee(employee, db)

    new_employee = Employee(**employee.model_dump())

    db.add(new_employee)
    db.commit()
    db.refresh(new_employee)

    return new_employee


# API 2: Get All Employees with Filtering and Pagination
@router.get("/", response_model=list[EmployeeResponse])
def get_employees(
    department_id: int | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db)
):
    query = db.query(Employee)

    if department_id is not None:
        department = db.query(Department).filter(
            Department.id == department_id
        ).first()

        if department is None:
            raise HTTPException(
                status_code=404,
                detail="Department not found"
            )

        query = query.filter(
            Employee.department_id == department_id
        )

    employees = query.offset(
        (page - 1) * limit
    ).limit(limit).all()

    return employees


# API 3: Search Employees
@router.get("/search", response_model=list[EmployeeResponse])
def search_employees(
    keyword: str = Query(..., min_length=1),
    db: Session = Depends(get_db)
):
    search_term = f"%{keyword}%"

    return db.query(Employee).filter(
        (Employee.name.ilike(search_term)) |
        (Employee.employee_id.ilike(search_term)) |
        (Employee.email_address.ilike(search_term))
    ).all()


# API 4: Get Employee by ID
@router.get("/{employee_id}", response_model=EmployeeResponse)
def get_employee(
    employee_id: int,
    db: Session = Depends(get_db)
):
    employee = db.query(Employee).filter(
        Employee.id == employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found"
        )

    return employee


# API 5: Update Employee
@router.put("/{employee_id}", response_model=EmployeeResponse)
def update_employee(
    employee_id: int,
    employee_data: EmployeeCreate,
    db: Session = Depends(get_db)
):
    employee = db.query(Employee).filter(
        Employee.id == employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found"
        )

    if employee_data.department_id is not None:
        department = db.query(Department).filter(
            Department.id == employee_data.department_id
        ).first()

        if department is None:
            raise HTTPException(
                status_code=404,
                detail="Department not found"
            )

    check_duplicate_employee(
        employee_data,
        db,
        exclude_id=employee_id
    )

    for key, value in employee_data.model_dump().items():
        setattr(employee, key, value)

    db.commit()
    db.refresh(employee)

    return employee


# API 6: Delete Employee
@router.delete("/{employee_id}")
def delete_employee(
    employee_id: int,
    db: Session = Depends(get_db)
):
    employee = db.query(Employee).filter(
        Employee.id == employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found"
        )

    db.delete(employee)
    db.commit()

    return {
        "message": "Employee deleted successfully"
    }
