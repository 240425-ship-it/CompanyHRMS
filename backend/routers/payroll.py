
from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from decimal import Decimal
from datetime import date

from backend.database.connection import get_db
from backend.models.payroll import Payroll
from backend.models.employee import Employee
from backend.routers.user import ensure_self_or_hr, get_current_user, require_roles
from backend.schemas.payroll import PayrollCreate, PayrollResponse


router = APIRouter(
    prefix="/payroll",
    tags=["Payroll"]
)


class MonthlyPayrollGenerateRequest(BaseModel):
    pay_month: int
    pay_year: int
    department_id: int | None = None
    branch_area: str | None = None


# Generate monthly payroll entries from saved Employee salary structures
@router.post("/generate-monthly")
def generate_monthly_payroll(
    req: MonthlyPayrollGenerateRequest,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    if not 1 <= req.pay_month <= 12:
        raise HTTPException(status_code=400, detail="Invalid pay month")
    if req.pay_year < 2000:
        raise HTTPException(status_code=400, detail="Invalid pay year")

    emp_query = db.query(Employee)
    if req.department_id is not None:
        emp_query = emp_query.filter(Employee.department_id == req.department_id)
    if req.branch_area:
        emp_query = emp_query.filter(Employee.branch_area.ilike(f"%{req.branch_area.strip()}%"))

    employees = emp_query.all()
    existing_emp_ids = {
        row[0]
        for row in db.query(Payroll.employee_id)
        .filter(Payroll.pay_month == req.pay_month, Payroll.pay_year == req.pay_year)
        .all()
    }

    created_count = 0
    skipped_existing = 0
    skipped_no_salary = 0

    for emp in employees:
        if emp.id in existing_emp_ids:
            skipped_existing += 1
            continue

        basic = Decimal(str(emp.basic_salary or 0))
        allowances = Decimal(str(emp.allowances or 0))
        deductions = Decimal(str(emp.default_deductions or 0))

        if basic <= 0:
            skipped_no_salary += 1
            continue

        net_salary = basic + allowances - deductions
        if net_salary < 0:
            skipped_no_salary += 1
            continue

        db.add(
            Payroll(
                employee_id=emp.id,
                pay_month=req.pay_month,
                pay_year=req.pay_year,
                basic_salary=basic,
                allowances=allowances,
                deductions=deductions,
                net_salary=net_salary,
                payment_status="Pending",
            )
        )
        created_count += 1

    db.commit()
    return {
        "created_count": created_count,
        "skipped_existing": skipped_existing,
        "skipped_no_salary": skipped_no_salary,
        "message": f"Generated {created_count} payroll entries for {req.pay_month}/{req.pay_year}.",
    }


# API 1: Create Payroll
@router.post("/", response_model=PayrollResponse)
def create_payroll(
    payroll: PayrollCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    employee = db.query(Employee).filter(
        Employee.id == payroll.employee_id
    ).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    if not 1 <= payroll.pay_month <= 12:
        raise HTTPException(status_code=400, detail="Invalid pay month")

    if payroll.pay_year < 2000:
        raise HTTPException(status_code=400, detail="Invalid pay year")

    if min(
        payroll.basic_salary,
        payroll.allowances,
        payroll.deductions
    ) < 0:
        raise HTTPException(
            status_code=400,
            detail="Salary amounts cannot be negative"
        )

    existing = db.query(Payroll).filter(
        Payroll.employee_id == payroll.employee_id,
        Payroll.pay_month == payroll.pay_month,
        Payroll.pay_year == payroll.pay_year
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Payroll already exists for this month"
        )

    net_salary = (
        Decimal(str(payroll.basic_salary))
        + Decimal(str(payroll.allowances))
        - Decimal(str(payroll.deductions))
    )

    if net_salary < 0:
        raise HTTPException(
            status_code=400,
            detail="Deductions exceed total earnings"
        )

    payroll_data = payroll.model_dump()
    if payroll_data.get("payment_status") == "Paid" and payroll_data.get("payment_date") is None:
        payroll_data["payment_date"] = date.today()

    new_payroll = Payroll(
        **payroll_data,
        net_salary=net_salary
    )

    db.add(new_payroll)
    db.commit()
    db.refresh(new_payroll)

    return new_payroll


# API 2: Get All Payroll Records
@router.get("/", response_model=list[PayrollResponse])
def get_payrolls(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    return (
        db.query(Payroll)
        .order_by(Payroll.pay_year.desc(), Payroll.pay_month.desc(), Payroll.id.desc())
        .all()
    )


# API 3: Get Employee Salary History
@router.get(
    "/employee/{employee_id}/history",
    response_model=list[PayrollResponse]
)
def get_employee_salary_history(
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

    return db.query(Payroll).filter(
        Payroll.employee_id == employee_id
    ).order_by(
        Payroll.pay_year.desc(),
        Payroll.pay_month.desc()
    ).all()


# API 4: Get Payroll by ID
@router.get("/{payroll_id}", response_model=PayrollResponse)
def get_payroll(
    payroll_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    payroll = db.query(Payroll).filter(
        Payroll.id == payroll_id
    ).first()

    if payroll is None:
        raise HTTPException(
            status_code=404,
            detail="Payroll record not found"
        )

    ensure_self_or_hr(current_user, payroll.employee_id)
    return payroll


# API 5: Update Payroll
@router.put("/{payroll_id}", response_model=PayrollResponse)
def update_payroll(
    payroll_id: int,
    payroll_data: PayrollCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    payroll = db.query(Payroll).filter(
        Payroll.id == payroll_id
    ).first()

    if payroll is None:
        raise HTTPException(
            status_code=404,
            detail="Payroll record not found"
        )

    employee = db.query(Employee).filter(
        Employee.id == payroll_data.employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found"
        )

    if not 1 <= payroll_data.pay_month <= 12:
        raise HTTPException(status_code=400, detail="Invalid pay month")

    if payroll_data.pay_year < 2000:
        raise HTTPException(status_code=400, detail="Invalid pay year")

    if min(
        payroll_data.basic_salary,
        payroll_data.allowances,
        payroll_data.deductions
    ) < 0:
        raise HTTPException(
            status_code=400,
            detail="Salary amounts cannot be negative"
        )

    duplicate = db.query(Payroll).filter(
        Payroll.employee_id == payroll_data.employee_id,
        Payroll.pay_month == payroll_data.pay_month,
        Payroll.pay_year == payroll_data.pay_year,
        Payroll.id != payroll_id
    ).first()

    if duplicate:
        raise HTTPException(
            status_code=400,
            detail="Payroll already exists for this month"
        )

    net_salary = (
        Decimal(str(payroll_data.basic_salary))
        + Decimal(str(payroll_data.allowances))
        - Decimal(str(payroll_data.deductions))
    )

    if net_salary < 0:
        raise HTTPException(
            status_code=400,
            detail="Deductions exceed total earnings"
        )

    for key, value in payroll_data.model_dump().items():
        setattr(payroll, key, value)

    payroll.net_salary = net_salary

    db.commit()
    db.refresh(payroll)

    return payroll


# API 6: Delete Payroll
@router.delete("/{payroll_id}")
def delete_payroll(
    payroll_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    payroll = db.query(Payroll).filter(
        Payroll.id == payroll_id
    ).first()

    if payroll is None:
        raise HTTPException(
            status_code=404,
            detail="Payroll record not found"
        )

    db.delete(payroll)
    db.commit()

    return {
        "message": "Payroll record deleted successfully"
    }


# API 7: Mark Salary as Paid
@router.put("/{payroll_id}/pay")
def mark_salary_paid(
    payroll_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    payroll = db.query(Payroll).filter(
        Payroll.id == payroll_id
    ).first()

    if payroll is None:
        raise HTTPException(
            status_code=404,
            detail="Payroll record not found"
        )

    if payroll.payment_status == "Paid":
        raise HTTPException(
            status_code=400,
            detail="Salary is already marked as paid"
        )

    payroll.payment_status = "Paid"
    payroll.payment_date = date.today()

    db.commit()
    db.refresh(payroll)

    return {
        "message": "Salary marked as paid successfully",
        "payroll_id": payroll.id,
        "payment_status": payroll.payment_status,
        "payment_date": payroll.payment_date
    }
