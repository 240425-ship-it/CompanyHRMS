from datetime import date
from pydantic import BaseModel, ConfigDict, field_validator


class EmployeeCreate(BaseModel):
    employee_id: str
    name: str
    phone_no: str | None = None
    email_address: str
    national_id: str | None = None
    id_expiry_date: date | None = None
    national_address: str | None = None
    passport_number: str | None = None
    local_address: str | None = None
    home_address: str | None = None
    branch_area: str | None = None
    branch_id: int | None = None
    position_id: int | None = None
    designation: str | None = None
    employee_type: str | None = "Full-Time"
    joining_date: date | None = None
    gender: str | None = None
    nationality: str | None = None
    date_of_birth: date | None = None
    emergency_contact_name: str | None = None
    emergency_contact_relation: str | None = None
    emergency_contact_phone: str | None = None
    biometric_user_id: str | None = None
    basic_salary: float | None = 0
    allowances: float | None = 0
    default_deductions: float | None = 0
    department_id: int | None = None
    reporting_manager_id: int | None = None
    shift_id: int | None = None

    @field_validator("basic_salary", "allowances", "default_deductions")
    @classmethod
    def validate_non_negative_salary(cls, value: float | None):
        if value is not None and value < 0:
            raise ValueError("Salary values cannot be negative")
        return value


class EmployeeResponse(EmployeeCreate):
    id: int
    department_name: str | None = None
    position_name: str | None = None
    branch_name: str | None = None
    reporting_manager_name: str | None = None
    reporting_manager_code: str | None = None
    shift_name: str | None = None

    model_config = ConfigDict(from_attributes=True)


class BulkImportRowError(BaseModel):
    row: int
    employee_id: str | None = None
    reason: str


class EmployeeBulkImportResult(BaseModel):
    total_rows: int
    created_count: int
    updated_count: int
    skipped_count: int
    errors: list[BulkImportRowError] = []
