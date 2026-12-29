from datetime import date, time
from pydantic import BaseModel, ConfigDict, field_validator


class TimetableCreate(BaseModel):
    code: str
    name: str
    check_in_time: time
    check_out_time: time
    grace_late_minutes: int = 15
    early_leave_minutes: int = 15
    break_minutes: int = 60
    work_hours_target: float = 8.0
    overtime_after_minutes: int = 30
    is_overnight: bool = False
    description: str | None = None

    @field_validator("grace_late_minutes", "early_leave_minutes", "break_minutes", "overtime_after_minutes")
    @classmethod
    def validate_non_negative_minutes(cls, value: int):
        if value < 0:
            raise ValueError("Minutes cannot be negative")
        return value

    @field_validator("work_hours_target")
    @classmethod
    def validate_work_hours(cls, value: float):
        if value <= 0 or value > 24:
            raise ValueError("Target work hours must be between 0 and 24")
        return value


class TimetableResponse(TimetableCreate):
    id: int

    model_config = ConfigDict(from_attributes=True)


class ShiftCreate(BaseModel):
    shift_code: str
    shift_name: str
    timetable_id: int
    work_days: str = "Mon,Tue,Wed,Thu,Fri"
    is_default: bool = False
    description: str | None = None


class ShiftResponse(ShiftCreate):
    id: int
    timetable_name: str | None = None
    check_in_time: time | None = None
    check_out_time: time | None = None
    employee_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class BulkShiftAssignRequest(BaseModel):
    employee_ids: list[int]


class AttendanceCreate(BaseModel):
    employee_id: int
    attendance_date: date
    status: str
    check_in: time | None = None
    check_out: time | None = None
    shift_id: int | None = None
    device_id: int | None = None
    source: str | None = "Manual"
    remarks: str | None = None

    @field_validator("check_out")
    @classmethod
    def validate_checkout_after_checkin(cls, value: time | None, info):
        check_in = info.data.get("check_in")
        if value is not None and check_in is not None and value <= check_in:
            raise ValueError("Check-out time must be later than check-in time")
        return value


class AttendanceResponse(BaseModel):
    id: int
    employee_id: int
    attendance_date: date
    status: str
    check_in: time | None = None
    check_out: time | None = None
    shift_id: int | None = None
    device_id: int | None = None
    worked_minutes: int | None = None
    late_minutes: int | None = 0
    overtime_minutes: int | None = 0
    source: str | None = "Manual"
    remarks: str | None = None
    employee_code: str | None = None
    employee_name: str | None = None
    department_name: str | None = None
    branch_area: str | None = None
    shift_name: str | None = None

    model_config = ConfigDict(from_attributes=True)


class AttendanceEmployeeSummaryRow(BaseModel):
    employee_id: int
    employee_code: str
    employee_name: str
    department_name: str | None = None
    branch_area: str | None = None
    shift_name: str | None = None
    total_days: int
    present_days: int
    late_days: int
    half_days: int
    absent_days: int
    leave_days: int
    total_worked_hours: float
    total_late_minutes: int
    total_overtime_hours: float


class AttendanceDetailedReportResponse(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    total_records: int
    summary_rows: list[AttendanceEmployeeSummaryRow]
    records: list[AttendanceResponse]
