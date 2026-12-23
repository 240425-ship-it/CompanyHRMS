from datetime import date
from pydantic import BaseModel, ConfigDict, Field, field_validator


class DocumentCreate(BaseModel):
    employee_id: int
    document_type: str = Field(min_length=2, max_length=80)
    document_number: str | None = None
    issue_date: date | None = None
    expiry_date: date
    notes: str | None = None

    @field_validator("expiry_date")
    @classmethod
    def validate_expiry_after_issue(cls, value: date, info):
        issue_date = info.data.get("issue_date")
        if issue_date and value < issue_date:
            raise ValueError("Expiry date cannot be before issue date")
        return value


class DocumentResponse(DocumentCreate):
    id: int
    employee_code: str | None = None
    employee_name: str | None = None
    department_name: str | None = None
    days_remaining: int
    expiry_status: str

    model_config = ConfigDict(from_attributes=True)

