import json
from datetime import date, datetime, time, timedelta
from sqlalchemy.orm import Session

from backend.models.employee import Employee
from backend.models.leave import Leave
from backend.models.rule import AttendanceRule, Holiday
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


def resolve_applicable_rule(
    employee: Employee | None,
    db: Session,
) -> AttendanceRule | None:
    """Strict rule priority: Employee > Branch > Department > Default."""
    if employee is not None:
        emp_rule = (
            db.query(AttendanceRule)
            .filter(
                AttendanceRule.is_active == True,
                AttendanceRule.scope_type == "Employee",
                AttendanceRule.employee_id == employee.id,
            )
            .order_by(AttendanceRule.id.desc())
            .first()
        )
        if emp_rule:
            return emp_rule

        if employee.branch_id is not None:
            branch_rule = (
                db.query(AttendanceRule)
                .filter(
                    AttendanceRule.is_active == True,
                    AttendanceRule.scope_type == "Branch",
                    AttendanceRule.branch_id == employee.branch_id,
                )
                .order_by(AttendanceRule.id.desc())
                .first()
            )
            if branch_rule:
                return branch_rule

        if employee.department_id is not None:
            dept_rule = (
                db.query(AttendanceRule)
                .filter(
                    AttendanceRule.is_active == True,
                    AttendanceRule.scope_type == "Department",
                    AttendanceRule.department_id == employee.department_id,
                )
                .order_by(AttendanceRule.id.desc())
                .first()
            )
            if dept_rule:
                return dept_rule

    return (
        db.query(AttendanceRule)
        .filter(
            AttendanceRule.is_active == True,
            AttendanceRule.scope_type == "Default",
        )
        .order_by(AttendanceRule.id.desc())
        .first()
    )


def check_holiday_weekend_leave(
    employee: Employee | None,
    att_date: date,
    shift: Shift | None,
    rule: AttendanceRule | None,
    db: Session,
) -> str | None:
    """Priority check before attendance punch rules: Holiday > Approved Leave > Weekend."""
    # 1. Holiday check (branch-specific or global holiday)
    holiday_query = db.query(Holiday).filter(Holiday.holiday_date == att_date)
    if employee and employee.branch_id is not None:
        holiday = holiday_query.filter(
            (Holiday.branch_id == employee.branch_id) | (Holiday.branch_id.is_(None))
        ).first()
    else:
        holiday = holiday_query.filter(Holiday.branch_id.is_(None)).first()
    if holiday:
        return "Holiday"

    # 2. Approved Leave check
    if employee is not None:
        leave = (
            db.query(Leave)
            .filter(
                Leave.employee_id == employee.id,
                Leave.status == "Approved",
                Leave.start_date <= att_date,
                Leave.end_date >= att_date,
            )
            .first()
        )
        if leave:
            return "Leave"

    # 3. Weekend check (against shift work_days if shift assigned, else rule weekend_days)
    day_abbr = att_date.strftime("%a")  # Mon, Tue, ...
    if shift and shift.work_days:
        work_days = {d.strip()[:3].lower() for d in shift.work_days.split(",") if d.strip()}
        if work_days and day_abbr.lower() not in work_days:
            return "Weekend"
    elif rule and rule.weekend_days:
        weekend_days = {d.strip()[:3].lower() for d in rule.weekend_days.split(",") if d.strip()}
        if day_abbr.lower() in weekend_days:
            return "Weekend"

    return None


def _build_effective_params(
    shift: Shift | None,
    rule: AttendanceRule | None,
) -> dict:
    timetable: Timetable | None = shift.timetable if shift else None
    shift_start = (
        rule.shift_start_time
        if rule
        else (timetable.check_in_time if timetable else time(9, 0))
    )
    shift_end = (
        rule.shift_end_time
        if rule
        else (timetable.check_out_time if timetable else time(18, 0))
    )
    rollover_cutoff = (
        rule.rollover_cutoff_time
        if rule
        else (timetable.rollover_cutoff_time if timetable else time(4, 0))
    )

    if timetable:
        # When an employee explicitly has a timetable/shift, inherit its times and mode
        shift_start = timetable.check_in_time
        shift_end = timetable.check_out_time
        rollover_cutoff = timetable.rollover_cutoff_time or rollover_cutoff

    grace_late = rule.grace_late_minutes if rule else (timetable.grace_late_minutes if timetable else 15)
    grace_early = rule.grace_early_out_minutes if rule else (timetable.early_leave_minutes if timetable else 15)
    auto_break_min = rule.auto_break_minutes if rule else (timetable.break_minutes if timetable else 60)
    auto_break_after_hrs = float(rule.auto_break_after_hours) if rule else 5.0
    full_day_min_hrs = float(rule.full_day_min_hours) if rule else float(timetable.work_hours_target if timetable else 8.0)
    half_day_min_hrs = float(rule.half_day_min_hours) if rule else (full_day_min_hrs * 0.5)
    ot_threshold = rule.overtime_threshold_minutes if rule else (timetable.overtime_after_minutes if timetable else 30)
    flag_missing = rule.flag_missing_punch if rule else True
    timetable_type = timetable.timetable_type if timetable else "Normal"
    is_overnight = bool(timetable.is_overnight) if timetable else (shift_end <= shift_start)

    return {
        "rule_id": rule.id if rule else None,
        "rule_name": rule.rule_name if rule else "Built-in Standard Rule",
        "scope_type": rule.scope_type if rule else "Default",
        "shift_id": shift.id if shift else None,
        "shift_name": shift.shift_name if shift else None,
        "timetable_type": timetable_type,
        "shift_start_time": shift_start.isoformat(),
        "shift_end_time": shift_end.isoformat(),
        "rollover_cutoff_time": rollover_cutoff.isoformat(),
        "grace_late_minutes": grace_late,
        "grace_early_out_minutes": grace_early,
        "full_day_min_hours": full_day_min_hrs,
        "half_day_min_hours": half_day_min_hrs,
        "auto_break_minutes": auto_break_min,
        "auto_break_after_hours": auto_break_after_hrs,
        "overtime_threshold_minutes": ot_threshold,
        "late_penalty_enabled": rule.late_penalty_enabled if rule else False,
        "late_penalty_grace_count": rule.late_penalty_grace_count if rule else 3,
        "late_penalty_type": rule.late_penalty_type if rule else "None",
        "late_penalty_value": float(rule.late_penalty_value) if rule else 0.0,
        "flag_missing_punch": flag_missing,
        "is_overnight": is_overnight,
    }


def evaluate_shift_metrics(
    employee: Employee | None,
    check_in: time | None,
    check_out: time | None,
    explicit_shift_id: int | None,
    requested_status: str | None,
    db: Session,
    allow_auto_status: bool = False,
    attendance_date: date | None = None,
    paired_punches: list[datetime] | None = None,
) -> dict:
    """Pair IN/OUT punches, apply priority rule resolution, calculate worked/late/early/OT, and capture rule snapshot."""
    shift = resolve_employee_shift(employee, explicit_shift_id, db)
    if explicit_shift_id is None and shift is None:
        # Check if rule carries a default shift
        rule_preview = resolve_applicable_rule(employee, db)
        if rule_preview and rule_preview.shift_id:
            shift = db.query(Shift).filter(Shift.id == rule_preview.shift_id).first()

    rule = resolve_applicable_rule(employee, db)
    params = _build_effective_params(shift, rule)

    att_day = attendance_date or date(2000, 1, 1)
    shift_start = time.fromisoformat(params["shift_start_time"])
    shift_end = time.fromisoformat(params["shift_end_time"])

    worked_minutes: int | None = None
    late_minutes = 0
    early_out_minutes = 0
    overtime_minutes = 0
    is_missed_punch = False

    # Priority 1: Check Holiday / Approved Leave / Weekend before regular punch rules
    calendar_override = None
    if attendance_date is not None and allow_auto_status:
        calendar_override = check_holiday_weekend_leave(employee, attendance_date, shift, rule, db)

    # Calculate gross minutes via paired punches (if supplied) or check_in / check_out pair
    gross_minutes: int | None = None
    if paired_punches and len(paired_punches) > 0:
        ordered = sorted(paired_punches)
        if len(ordered) == 1:
            is_missed_punch = True
        elif len(ordered) >= 2:
            total_secs = 0.0
            # Pair sequential IN/OUT pairs: (0,1), (2,3), ...
            pair_count = len(ordered) // 2
            for idx in range(pair_count):
                in_dt = ordered[idx * 2]
                out_dt = ordered[idx * 2 + 1]
                if out_dt > in_dt:
                    total_secs += (out_dt - in_dt).total_seconds()
            gross_minutes = int(total_secs // 60)
            if len(ordered) % 2 == 1:
                is_missed_punch = True
    else:
        if check_in is not None and check_out is not None:
            dt_in = datetime.combine(att_day, check_in)
            dt_out = datetime.combine(att_day, check_out)
            if dt_out <= dt_in:
                dt_out += timedelta(days=1)
            gross_minutes = int((dt_out - dt_in).total_seconds() // 60)
        elif (check_in is not None and check_out is None) or (check_in is None and check_out is not None):
            is_missed_punch = True

    if gross_minutes is not None:
        break_after_mins = int(params["auto_break_after_hours"] * 60)
        auto_break = params["auto_break_minutes"]
        if auto_break > 0 and gross_minutes >= break_after_mins and gross_minutes > auto_break:
            worked_minutes = gross_minutes - auto_break
        else:
            worked_minutes = gross_minutes

    # Normal vs Flexible timetable punctuality calculations
    sched_in = datetime.combine(att_day, shift_start)
    sched_out = datetime.combine(att_day, shift_end)
    if params["is_overnight"] or sched_out <= sched_in:
        sched_out += timedelta(days=1)

    if check_in is not None and params["timetable_type"] != "Flexible":
        actual_in = datetime.combine(att_day, check_in)
        grace_cutoff = sched_in + timedelta(minutes=params["grace_late_minutes"])
        if actual_in > grace_cutoff:
            late_minutes = int((actual_in - sched_in).total_seconds() // 60)

    if check_out is not None:
        actual_out = datetime.combine(att_day, check_out)
        if check_in is not None and actual_out <= datetime.combine(att_day, check_in):
            actual_out += timedelta(days=1)

        if params["timetable_type"] != "Flexible":
            early_cutoff = sched_out - timedelta(minutes=params["grace_early_out_minutes"])
            if actual_out < early_cutoff:
                early_out_minutes = int((sched_out - actual_out).total_seconds() // 60)

            ot_cutoff = sched_out + timedelta(minutes=params["overtime_threshold_minutes"])
            if actual_out > ot_cutoff:
                overtime_minutes = int((actual_out - sched_out).total_seconds() // 60)
        elif worked_minutes is not None:
            target_mins = int(params["full_day_min_hours"] * 60)
            if worked_minutes > target_mins + params["overtime_threshold_minutes"]:
                overtime_minutes = worked_minutes - target_mins

    # Resolve final status
    status = requested_status or "Present"
    if allow_auto_status:
        if calendar_override and check_in is None and check_out is None:
            status = calendar_override
        elif is_missed_punch and params["flag_missing_punch"] and check_out is None:
            status = "Missed Punch"
        elif check_in is None and check_out is None:
            status = calendar_override or "Absent"
        elif worked_minutes is not None:
            worked_hrs = worked_minutes / 60.0
            if worked_hrs < params["half_day_min_hours"]:
                status = "Absent"
            elif worked_hrs < params["full_day_min_hours"]:
                status = "Half-Day"
            elif late_minutes > 0:
                status = "Late"
            else:
                status = "Present"
        elif late_minutes > 0:
            status = "Late"
        else:
            status = "Present"

    snapshot = {
        **params,
        "calendar_override": calendar_override,
        "evaluated_status": status,
        "worked_minutes": worked_minutes,
        "late_minutes": late_minutes,
        "early_out_minutes": early_out_minutes,
        "overtime_minutes": overtime_minutes,
        "is_missed_punch": is_missed_punch,
    }

    return {
        "shift_id": params["shift_id"],
        "status": status,
        "worked_minutes": worked_minutes,
        "late_minutes": late_minutes,
        "early_out_minutes": early_out_minutes,
        "overtime_minutes": overtime_minutes,
        "is_missed_punch": is_missed_punch,
        "rule_snapshot_json": json.dumps(snapshot),
    }
