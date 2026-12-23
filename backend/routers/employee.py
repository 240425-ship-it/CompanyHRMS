from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.employee import Employee
from backend.models.department import Department
from backend.routers.user import require_roles
from backend.schemas.employee import EmployeeCreate, EmployeeResponse


router = APIRouter(
    prefix="/employees",
    tags=["Employees"],
    dependencies=[Depends(require_roles("Admin", "HR"))],
)


def _normalize_employee_payload(employee_data: EmployeeCreate) -> dict:
    """Trim required identifiers and convert blank optional strings to None."""
    payload = employee_data.model_dump()
    payload["employee_id"] = payload["employee_id"].strip()
    payload["name"] = payload["name"].strip()
    payload["email_address"] = payload["email_address"].strip().lower()
    optional_fields = (
        "phone_no",
        "national_id",
        "national_address",
        "passport_number",
        "local_address",
        "home_address",
    )
    for field in optional_fields:
        if isinstance(payload.get(field), str) and not payload[field].strip():
            payload[field] = None
    return payload


def _validate_department(department_id: int | None, db: Session) -> None:
    if department_id is None:
        return
    department = db.query(Department).filter(Department.id == department_id).first()
    if department is None:
        raise HTTPException(status_code=404, detail="Department not found")


# Check for duplicate employee details
def check_duplicate_employee(
    payload: dict,
    db: Session,
    exclude_id: int | None = None,
):
    unique_fields = [
        ("employee_id", "Employee ID"),
        ("email_address", "Email address"),
        ("national_id", "National ID"),
        ("passport_number", "Passport number"),
    ]

    for field, label in unique_fields:
        value = payload.get(field)
        if not value:
            continue

        query = db.query(Employee).filter(getattr(Employee, field) == value)

        if exclude_id is not None:
            query = query.filter(Employee.id != exclude_id)

        if query.first():
            raise HTTPException(
                status_code=409,
                detail=f"{label} already exists",
            )


# API 1: Create Employee
@router.post("/", response_model=EmployeeResponse)
def create_employee(
    employee: EmployeeCreate,
    db: Session = Depends(get_db),
):
    payload = _normalize_employee_payload(employee)
    _validate_department(payload.get("department_id"), db)
    check_duplicate_employee(payload, db)

    new_employee = Employee(**payload)

    db.add(new_employee)
    db.commit()
    db.refresh(new_employee)

    return new_employee


# API 2: Get All Employees with Optional Filtering and Pagination
@router.get("/", response_model=list[EmployeeResponse])
def get_employees(
    department_id: int | None = None,
    page: int = Query(1, ge=1),
    limit: int | None = Query(None, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    query = db.query(Employee)

    if department_id is not None:
        _validate_department(department_id, db)
        query = query.filter(Employee.department_id == department_id)

    query = query.order_by(Employee.id.desc())
    if limit is not None:
        query = query.offset((page - 1) * limit).limit(limit)

    return query.all()


# API 3: Search Employees
@router.get("/search", response_model=list[EmployeeResponse])
def search_employees(
    keyword: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    search_term = f"%{keyword}%"

    return db.query(Employee).filter(
        (Employee.name.ilike(search_term))
        | (Employee.employee_id.ilike(search_term))
        | (Employee.email_address.ilike(search_term))
    ).all()


# API 4: Get Employee by ID
@router.get("/{employee_id}", response_model=EmployeeResponse)
def get_employee(
    employee_id: int,
    db: Session = Depends(get_db),
):
    employee = db.query(Employee).filter(Employee.id == employee_id).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    return employee


# API 5: Update Employee
@router.put("/{employee_id}", response_model=EmployeeResponse)
def update_employee(
    employee_id: int,
    employee_data: EmployeeCreate,
    db: Session = Depends(get_db),
):
    employee = db.query(Employee).filter(Employee.id == employee_id).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    payload = _normalize_employee_payload(employee_data)
    _validate_department(payload.get("department_id"), db)
    check_duplicate_employee(payload, db, exclude_id=employee_id)

    for key, value in payload.items():
        setattr(employee, key, value)

    db.commit()
    db.refresh(employee)

    return employee


# API 6: Delete Employee
@router.delete("/{employee_id}")
def delete_employee(
    employee_id: int,
    db: Session = Depends(get_db),
):
    employee = db.query(Employee).filter(Employee.id == employee_id).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    try:
        db.delete(employee)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Cannot delete employee while linked attendance, leave, payroll, or user records exist.",
        )

    return {"message": "Employee deleted successfully"}
