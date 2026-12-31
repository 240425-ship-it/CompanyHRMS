from datetime import time
from sqlalchemy import Boolean, Column, Date, ForeignKey, Integer, Numeric, String, Time
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class AttendanceRule(Base):
    __tablename__ = "attendance_rules"

    id = Column(Integer, primary_key=True, index=True)

    rule_name = Column(String, nullable=False)
    # Priority: Employee > Branch > Department > Default
    scope_type = Column(String, nullable=False, default="Default")  # Default | Department | Branch | Employee

    employee_id = Column(Integer, ForeignKey("employees.id", ondelete="CASCADE"), nullable=True)
    branch_id = Column(Integer, ForeignKey("branches.id", ondelete="CASCADE"), nullable=True)
    department_id = Column(Integer, ForeignKey("departments.id", ondelete="CASCADE"), nullable=True)
    shift_id = Column(Integer, ForeignKey("shifts.id", ondelete="SET NULL"), nullable=True)

    # Core rule parameters
    shift_start_time = Column(Time, nullable=False, default=time(9, 0))
    shift_end_time = Column(Time, nullable=False, default=time(18, 0))
    rollover_cutoff_time = Column(Time, nullable=False, default=time(4, 0))

    grace_late_minutes = Column(Integer, nullable=False, default=15)
    grace_early_out_minutes = Column(Integer, nullable=False, default=15)
    full_day_min_hours = Column(Numeric(5, 2), nullable=False, default=7.5)
    half_day_min_hours = Column(Numeric(5, 2), nullable=False, default=4.0)

    auto_break_minutes = Column(Integer, nullable=False, default=60)
    auto_break_after_hours = Column(Numeric(5, 2), nullable=False, default=5.0)
    overtime_threshold_minutes = Column(Integer, nullable=False, default=30)

    late_penalty_enabled = Column(Boolean, nullable=False, default=False)
    late_penalty_grace_count = Column(Integer, nullable=False, default=3)
    late_penalty_type = Column(String, nullable=False, default="None")  # None | Quarter-Day | Half-Day | Fixed Amount
    late_penalty_value = Column(Numeric(10, 2), nullable=False, default=0)

    flag_missing_punch = Column(Boolean, nullable=False, default=True)
    weekend_days = Column(String, nullable=False, default="Sat,Sun")
    is_active = Column(Boolean, nullable=False, default=True)
    notes = Column(String, nullable=True)

    employee = relationship("Employee")
    branch = relationship("Branch")
    department = relationship("Department")
    shift = relationship("Shift")


class Holiday(Base):
    __tablename__ = "holidays"

    id = Column(Integer, primary_key=True, index=True)

    holiday_date = Column(Date, nullable=False, index=True)
    holiday_name = Column(String, nullable=False)
    branch_id = Column(Integer, ForeignKey("branches.id", ondelete="CASCADE"), nullable=True)
    description = Column(String, nullable=True)

    branch = relationship("Branch")

