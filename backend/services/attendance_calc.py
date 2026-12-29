from datetime import date, datetime, time, timedelta
from sqlalchemy.orm import Session

from backend.models.employee import Employee
from backend.models.shift import Shift, Timetable


def resolve_employee_shift(
    employee: Employee | None,
    explicit_shift_id: int | None,
    db: Session,
) -> Shift | None:
    """Resolve the active shift from explicit override, employee profile, or company default."""
    if explicit_shift_id is not None:
        return db.query(Shift).filter(Shift.id == explicit_shift_id).first()
    if employee is not None and employee.shift_id is not None:
        return db.query(Shift).filter(Shift.id == employee.shift_id).first()
    return db.query(Shift).filter(Shift.is_default == True).first()


def evaluate_shift_metrics(
    employee: Employee | None,
    check_in: time | None,
    check_out: time | None,
    explicit_shift_id: int | None,
    requested_status: str | None,
    db: Session,
    allow_auto_status: bool = False,
) -> dict:
    """Calculate shift ID, worked minutes, late minutes, overtime minutes, and attendance status."""
    shift = resolve_employee_shift(employee, explicit_shift_id, db)
    timetable: Timetable | None = shift.timetable if shift else None

    worked_minutes: int | None = None
    late_minutes = 0
    overtime_minutes = 0
    status = requested_status or "Present"

    ref_date = date(2000, 1, 1)

    if check_in is not None and check_out is not None:
        dt_in = datetime.combine(ref_date, check_in)
        dt_out = datetime.combine(ref_date, check_out)
        if dt_out <= dt_in:
            dt_out += timedelta(days=1)
        gross_minutes = int((dt_out - dt_in).total_seconds() // 60)
        break_mins = timetable.break_minutes if timetable else 0
        if gross_minutes >= 240 and break_mins > 0 and gross_minutes > break_mins:
            worked_minutes = gross_minutes - break_mins
        else:
            worked_minutes = gross_minutes

    if timetable is not None:
        sched_in = datetime.combine(ref_date, timetable.check_in_time)
        sched_out = datetime.combine(ref_date, timetable.check_out_time)
        if timetable.is_overnight or sched_out <= sched_in:
            sched_out += timedelta(days=1)

        if check_in is not None:
            actual_in = datetime.combine(ref_date, check_in)
            grace_cutoff = sched_in + timedelta(minutes=timetable.grace_late_minutes)
            if actual_in > grace_cutoff:
                late_minutes = int((actual_in - sched_in).total_seconds() // 60)

        if check_out is not None:
            actual_out = datetime.combine(ref_date, check_out)
            if check_in is not None and actual_out <= datetime.combine(ref_date, check_in):
                actual_out += timedelta(days=1)
            ot_cutoff = sched_out + timedelta(minutes=timetable.overtime_after_minutes)
            if actual_out > ot_cutoff:
                overtime_minutes = int((actual_out - sched_out).total_seconds() // 60)

        if allow_auto_status and status not in {"Leave", "Absent"}:
            target_minutes = float(timetable.work_hours_target or 8.0) * 60.0
            if worked_minutes is not None and worked_minutes < (target_minutes * 0.5):
                status = "Half-Day"
            elif late_minutes > 0:
                status = "Late"
            else:
                status = "Present"

    return {
        "shift_id": shift.id if shift else None,
        "status": status,
        "worked_minutes": worked_minutes,
        "late_minutes": late_minutes,
        "overtime_minutes": overtime_minutes,
    }

