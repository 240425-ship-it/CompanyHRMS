from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class BiometricDevice(Base):
    __tablename__ = "biometric_devices"

    id = Column(Integer, primary_key=True, index=True)

    device_name = Column(String, nullable=False)
    serial_number = Column(String, unique=True, nullable=False, index=True)
    ip_address = Column(String, nullable=False)
    port = Column(Integer, nullable=False, default=4370)
    branch_area = Column(String, nullable=True)
    device_model = Column(String, nullable=False, default="ZKTeco SpeedFace-V5L")
    protocol = Column(String, nullable=False, default="ZKTeco ADMS / Push")
    comm_key = Column(String, nullable=True)
    api_token = Column(String, nullable=False)

    status = Column(String, nullable=False, default="Online")
    heartbeat_interval_sec = Column(Integer, nullable=False, default=60)
    last_sync_at = Column(DateTime(timezone=True), nullable=True)
    last_heartbeat_at = Column(DateTime(timezone=True), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    notes = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    punch_logs = relationship(
        "BiometricPunchLog",
        back_populates="device",
        cascade="all, delete-orphan",
    )


class BiometricPunchLog(Base):
    __tablename__ = "biometric_punch_logs"

    id = Column(Integer, primary_key=True, index=True)

    device_id = Column(
        Integer,
        ForeignKey("biometric_devices.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    biometric_pin = Column(String, nullable=False, index=True)
    punch_time = Column(DateTime, nullable=False, index=True)
    punch_state = Column(String, nullable=False, default="Check In")
    verify_mode = Column(String, nullable=False, default="Fingerprint")
    work_code = Column(String, nullable=True)
    sync_source = Column(String, nullable=False, default="Device Punch")
    processed_to_attendance = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    device = relationship("BiometricDevice", back_populates="punch_logs")
    employee = relationship("Employee")

    __table_args__ = (
        UniqueConstraint(
            "device_id",
            "biometric_pin",
            "punch_time",
            name="unique_device_pin_punch_time",
        ),
    )

