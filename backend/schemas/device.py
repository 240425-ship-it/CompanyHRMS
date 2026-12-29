from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class BiometricDeviceCreate(BaseModel):
    device_name: str
    serial_number: str
    ip_address: str
    port: int = Field(4370, ge=1, le=65535)
    branch_area: str | None = None
    device_model: str = "ZKTeco SpeedFace-V5L"
    protocol: str = "ZKTeco ADMS / Push"
    comm_key: str | None = None
    heartbeat_interval_sec: int = Field(60, ge=5, le=3600)
    is_active: bool = True
    notes: str | None = None


class BiometricDeviceResponse(BaseModel):
    id: int
    device_name: str
    serial_number: str
    ip_address: str
    port: int
    branch_area: str | None = None
    device_model: str
    protocol: str
    has_comm_key: bool = False
    api_token: str
    status: str
    heartbeat_interval_sec: int
    last_sync_at: datetime | None = None
    last_heartbeat_at: datetime | None = None
    is_active: bool
    notes: str | None = None
    created_at: datetime
    total_punches: int = 0
    pending_punches: int = 0
    enrolled_employees: int = 0

    model_config = ConfigDict(from_attributes=True)


class DevicePunchCreate(BaseModel):
    employee_id: int | None = None
    biometric_pin: str | None = None
    punch_time: datetime | None = None
    punch_state: str = "Check In"
    verify_mode: str = "Fingerprint"
    work_code: str | None = None


class RawPunchItem(BaseModel):
    biometric_pin: str
    punch_time: datetime
    punch_state: str = "Check In"
    verify_mode: str = "Fingerprint"
    work_code: str | None = None


class DeviceBatchSyncRequest(BaseModel):
    punches: list[RawPunchItem] = []


class AdmsPushRequest(BaseModel):
    serial_number: str
    api_token: str | None = None
    punches: list[RawPunchItem]


class BiometricPunchLogResponse(BaseModel):
    id: int
    device_id: int
    device_name: str | None = None
    device_serial: str | None = None
    employee_id: int | None = None
    employee_code: str | None = None
    employee_name: str | None = None
    branch_area: str | None = None
    biometric_pin: str
    punch_time: datetime
    punch_state: str
    verify_mode: str
    work_code: str | None = None
    sync_source: str
    processed_to_attendance: bool

    model_config = ConfigDict(from_attributes=True)

