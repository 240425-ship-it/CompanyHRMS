from datetime import date, datetime, time
from pydantic import BaseModel, ConfigDict, field_validator


class TimetableCreate(BaseModel):
    code: str
    name: str
    timetable_type: str = "Normal"  # Normal | Flexible
    check_in_time: time
    check_out_time: time
    rollover_cutoff_time: time = time(4, 0)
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
    timetable_type: str = "Normal"
    check_in_time: time | None = None
    check_out_time: time | None = None
    employee_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class BulkShiftAssignRequest(BaseModel):
    employee_ids: list[int]


class AttendanceRuleCreate(BaseModel):
    rule_name: str
    scope_type: str = "Default"  # Default | Department | Branch | Employee
    employee_id: int | None = None
    branch_id: int | None = None
    department_id: int | None = None
    shift_id: int | None = None
    shift_start_time: time = time(9, 0)
    shift_end_time: time = time(18, 0)
    rollover_cutoff_time: time = time(4, 0)
    grace_late_minutes: int = 15
    grace_early_out_minutes: int = 15
    full_day_min_hours: float = 7.5
    half_day_min_hours: float = 4.0
    auto_break_minutes: int = 60
    auto_break_after_hours: float = 5.0
    overtime_threshold_minutes: int = 30
    late_penalty_enabled: bool = False
    late_penalty_grace_count: int = 3
    late_penalty_type: str = "None"
    late_penalty_value: float = 0
    flag_missing_punch: bool = True
    weekend_days: str = "Sat,Sun"
    is_active: bool = True
    notes: str | None = None


class AttendanceRuleResponse(AttendanceRuleCreate):
    id: int
    employee_name: str | None = None
    branch_name: str | None = None
    department_name: str | None = None
    shift_name: str | None = None
    priority_rank: int = 4

    model_config = ConfigDict(from_attributes=True)


class HolidayCreate(BaseModel):
    holiday_date: date
    holiday_name: str
    branch_id: int | None = None
    description: str | None = None


class HolidayResponse(HolidayCreate):
    id: int
    branch_name: str | None = None

    model_config = ConfigDict(from_attributes=True)


class ManualPunchRequest(BaseModel):
    employee_id: int
    attendance_date: date
    check_in: time | None = None
    check_out: time | None = None
    shift_id: int | None = None
    remarks: str | None = None


class AttendanceLockRequest(BaseModel):
    start_date: date
    end_date: date
    department_id: int | None = None
    branch_area: str | None = None


class AttendanceCreate(BaseModel):
    employee_id: int
    attendance_date: date
    status: str
    check_in: time | None = None
    check_out: time | None = None
    shift_id: int | None = None
    device_id: int | None = None
    source: str | None = "Manual"
    is_manual_punch: bool = False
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
    early_out_minutes: int | None = 0
    overtime_minutes: int | None = 0
    source: str | None = "Manual"
    is_missed_punch: bool = False
    is_manual_punch: bool = False
    is_locked: bool = False
    locked_at: datetime | None = None
    rule_snapshot_json: str | None = None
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
    missed_punch_days: int = 0
    manual_punch_days: int = 0
    total_worked_hours: float
    total_late_minutes: int
    total_early_out_minutes: int = 0
    total_overtime_hours: float


class AttendanceDetailedReportResponse(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    total_records: int
    summary_rows: list[AttendanceEmployeeSummaryRow]
    records: list[AttendanceResponse]


class MonthlyTimesheetDayCell(BaseModel):
    day: int
    date: date
    weekday: str
    check_in: str | None = None
    break_out: str | None = None
    break_in: str | None = None
    check_out: str | None = None
    worked_hhmm: str | None = None
    late_hhmm: str | None = None
    early_out_hhmm: str | None = None
    overtime_hhmm: str | None = None
    status_code: str = ""  # P | LT | MP | A | HD | L | W | H | ''
    status_label: str = ""
    is_manual_punch: bool = False
    is_locked: bool = False


class MonthlyTimesheetTotals(BaseModel):
    present_days: int = 0
    day_off_days: int = 0
    holiday_days: int = 0
    absent_days: int = 0
    leave_days: int = 0
    late_days: int = 0
    half_days: int = 0
    missing_punches: int = 0
    manual_punches: int = 0
    total_worked_hhmm: str = "0:00"
    total_late_hhmm: str = "0:00"
    total_early_out_hhmm: str = "0:00"
    total_overtime_hhmm: str = "0:00"


class MonthlyTimesheetResponse(BaseModel):
    document_ref: str
    month: int
    year: int
    month_label: str
    calendar_days: int
    period_start: date
    period_end: date
    month_status: str
    generated_at: datetime
    generated_by: str
    employee_pk: int
    employee_code: str
    employee_name: str
    designation: str | None = None
    department_name: str | None = None
    branch_name: str | None = None
    national_id: str | None = None
    timetable_label: str | None = None
    days: list[MonthlyTimesheetDayCell]
    totals: MonthlyTimesheetTotals
