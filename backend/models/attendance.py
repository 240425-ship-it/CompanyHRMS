from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class Attendance(Base):
    __tablename__ = "attendance"

    id = Column(Integer, primary_key=True, index=True)

    employee_id = Column(
        Integer,
        ForeignKey("employees.id"),
        nullable=False
    )

    attendance_date = Column(Date, nullable=False)

    status = Column(String, nullable=False)

    check_in = Column(Time, nullable=True)

    check_out = Column(Time, nullable=True)

    shift_id = Column(
        Integer,
        ForeignKey("shifts.id", ondelete="SET NULL"),
        nullable=True,
    )

    device_id = Column(
        Integer,
        ForeignKey("biometric_devices.id", ondelete="SET NULL"),
        nullable=True,
    )

    worked_minutes = Column(Integer, nullable=True)
    late_minutes = Column(Integer, nullable=True, default=0)
    early_out_minutes = Column(Integer, nullable=True, default=0)
    overtime_minutes = Column(Integer, nullable=True, default=0)
    source = Column(String, nullable=True, default="Manual")

    is_missed_punch = Column(Boolean, nullable=False, default=False)
    is_manual_punch = Column(Boolean, nullable=False, default=False)
    is_locked = Column(Boolean, nullable=False, default=False)
    locked_at = Column(DateTime(timezone=True), nullable=True)
    rule_snapshot_json = Column(Text, nullable=True)

    remarks = Column(String, nullable=True)

    employee = relationship("Employee")
    shift = relationship("Shift")
    device = relationship("BiometricDevice")

    __table_args__ = (
        UniqueConstraint(
            "employee_id",
            "attendance_date",
            name="unique_employee_attendance"
        ),
    )
