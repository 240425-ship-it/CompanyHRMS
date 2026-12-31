from datetime import time
from sqlalchemy import Boolean, Column, ForeignKey, Integer, Numeric, String, Time
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class Timetable(Base):
    __tablename__ = "timetables"

    id = Column(Integer, primary_key=True, index=True)

    code = Column(String, unique=True, nullable=False)
    name = Column(String, unique=True, nullable=False)
    timetable_type = Column(String, nullable=False, default="Normal")  # Normal | Flexible

    check_in_time = Column(Time, nullable=False)
    check_out_time = Column(Time, nullable=False)
    rollover_cutoff_time = Column(Time, nullable=False, default=time(4, 0))

    grace_late_minutes = Column(Integer, nullable=False, default=15)
    early_leave_minutes = Column(Integer, nullable=False, default=15)
    break_minutes = Column(Integer, nullable=False, default=60)
    work_hours_target = Column(Numeric(5, 2), nullable=False, default=8.0)
    overtime_after_minutes = Column(Integer, nullable=False, default=30)
    is_overnight = Column(Boolean, nullable=False, default=False)
    description = Column(String, nullable=True)

    shifts = relationship("Shift", back_populates="timetable")


class Shift(Base):
    __tablename__ = "shifts"

    id = Column(Integer, primary_key=True, index=True)

    shift_code = Column(String, unique=True, nullable=False)
    shift_name = Column(String, unique=True, nullable=False)

    timetable_id = Column(
        Integer,
        ForeignKey("timetables.id", ondelete="RESTRICT"),
        nullable=False,
    )

    work_days = Column(String, nullable=False, default="Mon,Tue,Wed,Thu,Fri")
    is_default = Column(Boolean, nullable=False, default=False)
    description = Column(String, nullable=True)

    timetable = relationship("Timetable", back_populates="shifts")
    employees = relationship("Employee", back_populates="shift")

    @property
    def timetable_name(self):
        return self.timetable.name if self.timetable else None

    @property
    def timetable_type(self):
        return self.timetable.timetable_type if self.timetable else "Normal"

    @property
    def check_in_time(self):
        return self.timetable.check_in_time if self.timetable else None

    @property
    def check_out_time(self):
        return self.timetable.check_out_time if self.timetable else None
