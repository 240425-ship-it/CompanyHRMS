
from pydantic import BaseModel, ConfigDict, field_validator
from datetime import date


class LeaveCreate(BaseModel):
    employee_id: int
    leave_type: str
    start_date: date
    end_date: date
    reason: str

    @field_validator("end_date")
    @classmethod
    def validate_end_date(cls, value, info):
        start_date = info.data.get("start_date")

        if start_date and value < start_date:
            raise ValueError("End date cannot be before start date")

        return value


class LeaveResponse(LeaveCreate):
    id: int
    status: str
    applied_date: date

    model_config = ConfigDict(from_attributes=True)
