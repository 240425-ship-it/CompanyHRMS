from pydantic import BaseModel, ConfigDict


class EmployeeCreate(BaseModel):
    employee_id: str
    name: str
    phone_no: str | None = None
    email_address: str
    national_id: str | None = None
    national_address: str | None = None
    passport_number: str | None = None
    local_address: str | None = None
    home_address: str | None = None
    department_id: int | None = None


class EmployeeResponse(EmployeeCreate):
    id: int
    department_name: str | None = None

    model_config = ConfigDict(from_attributes=True)
