
from pydantic import BaseModel, ConfigDict
from datetime import date


class PayrollCreate(BaseModel):
    employee_id: int
    pay_month: int
    pay_year: int

    basic_salary: float
    allowances: float = 0
    deductions: float = 0

    payment_status: str = "Pending"
    payment_date: date | None = None


class PayrollResponse(PayrollCreate):
    id: int
    net_salary: float

    model_config = ConfigDict(from_attributes=True)
