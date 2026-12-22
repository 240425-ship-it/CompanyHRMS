
from datetime import date, time
from pydantic import BaseModel, ConfigDict


class AttendanceCreate(BaseModel):
    employee_id: int
    attendance_date: date
    status: str
    check_in: time | None = None
    check_out: time | None = None
    remarks: str | None = None


class AttendanceResponse(AttendanceCreate):
    id: int

    model_config = ConfigDict(from_attributes=True)
