from datetime import date, time
from pydantic import BaseModel, ConfigDict, field_validator


class AttendanceCreate(BaseModel):
    employee_id: int
    attendance_date: date
    status: str
    check_in: time | None = None
    check_out: time | None = None
    remarks: str | None = None

    @field_validator("check_out")
    @classmethod
    def validate_checkout_after_checkin(cls, value: time | None, info):
        check_in = info.data.get("check_in")
        if value is not None and check_in is not None and value <= check_in:
            raise ValueError("Check-out time must be later than check-in time")
        return value


class AttendanceResponse(AttendanceCreate):
    id: int

    model_config = ConfigDict(from_attributes=True)
