
from pydantic import BaseModel, ConfigDict


class EmployeeCreate(BaseModel):
    employee_id: str
    name: str
    phone_no: str
    email_address: str
    national_id: str
    national_address: str
    passport_number: str
    local_address: str
    home_address: str
    department_id: int | None = None


class EmployeeResponse(EmployeeCreate):
    id: int
    department_name: str | None = None

    model_config = ConfigDict(from_attributes=True)
