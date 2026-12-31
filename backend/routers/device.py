import csv
import io
import ipaddress
import secrets
import socket
from collections import defaultdict
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from openpyxl import load_workbook
from sqlalchemy.orm import Session, joinedload

from backend.database.connection import get_db
from backend.models.attendance import Attendance
from backend.models.device import BiometricDevice, BiometricPunchLog
from backend.models.employee import Employee
from backend.models.shift import Shift
from backend.routers.user import require_roles
from backend.schemas.device import (
    AdmsPushRequest,
    BiometricDeviceCreate,
    BiometricDeviceResponse,
    BiometricPunchLogResponse,
    DeviceBatchSyncRequest,
    DevicePunchCreate,
)
from backend.services.attendance_calc import evaluate_shift_metrics


router = APIRouter(
    prefix="/devices",
    tags=["Biometric Devices"],
)

ZK_PUNCH_STATE_MAP = {
    "0": "Check In",
    "1": "Check Out",
    "2": "Break Out",
    "3": "Break In",
    "4": "Overtime In",
    "5": "Overtime Out",
    "check in": "Check In",
    "checkin": "Check In",
    "in": "Check In",
    "check out": "Check Out",
    "checkout": "Check Out",
    "out": "Check Out",
}

ZK_VERIFY_MODE_MAP = {
    "0": "Password",
    "1": "Fingerprint",
    "2": "Card",
    "3": "Password",
    "4": "Card",
    "15": "Face",
    "25": "Palm",
}


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _serialize_device(device: BiometricDevice, db: Session) -> dict:
    total_punches = db.query(BiometricPunchLog).filter(BiometricPunchLog.device_id == device.id).count()
    pending_punches = (
        db.query(BiometricPunchLog)
        .filter(
            BiometricPunchLog.device_id == device.id,
            BiometricPunchLog.processed_to_attendance == False,
        )
        .count()
    )

    emp_query = db.query(Employee)
    if device.branch_area:
        emp_query = emp_query.filter(Employee.branch_area.ilike(device.branch_area.strip()))
    enrolled_employees = emp_query.filter(Employee.biometric_user_id.isnot(None)).count()

    return {
        "id": device.id,
        "device_name": device.device_name,
        "serial_number": device.serial_number,
        "ip_address": device.ip_address,
        "port": device.port,
        "branch_area": device.branch_area,
        "device_model": device.device_model,
        "protocol": device.protocol,
        "has_comm_key": bool(device.comm_key),
        "api_token": device.api_token,
        "status": device.status,
        "heartbeat_interval_sec": device.heartbeat_interval_sec,
        "last_sync_at": device.last_sync_at,
        "last_heartbeat_at": device.last_heartbeat_at,
        "is_active": device.is_active,
        "notes": device.notes,
        "created_at": device.created_at,
        "total_punches": total_punches,
        "pending_punches": pending_punches,
        "enrolled_employees": enrolled_employees,
    }


def _serialize_punch(log: BiometricPunchLog) -> dict:
    emp = log.employee
    dev = log.device
    return {
        "id": log.id,
        "device_id": log.device_id,
        "device_name": dev.device_name if dev else None,
        "device_serial": dev.serial_number if dev else None,
        "employee_id": log.employee_id,
        "employee_code": emp.employee_id if emp else None,
        "employee_name": emp.name if emp else None,
        "branch_area": emp.branch_area if emp else (dev.branch_area if dev else None),
        "biometric_pin": log.biometric_pin,
        "punch_time": log.punch_time,
        "punch_state": log.punch_state,
        "verify_mode": log.verify_mode,
        "work_code": log.work_code,
        "sync_source": log.sync_source,
        "processed_to_attendance": log.processed_to_attendance,
    }


def _build_employee_pin_lookup(db: Session) -> dict[str, Employee]:
    employees = db.query(Employee).options(joinedload(Employee.shift).joinedload(Shift.timetable)).all()
    lookup: dict[str, Employee] = {}
    for emp in employees:
        if emp.biometric_user_id:
            lookup[emp.biometric_user_id.strip().lower()] = emp
        lookup[emp.employee_id.strip().lower()] = emp
        lookup[str(emp.id)] = emp
    return lookup


def _consolidate_punches_to_attendance(
    punches: list[BiometricPunchLog],
    device: BiometricDevice,
    db: Session,
) -> dict:
    """Match unprocessed biometric punches to employees and create/update daily Attendance."""
    pin_lookup = _build_employee_pin_lookup(db)
    grouped: dict[tuple[int, date], list[BiometricPunchLog]] = defaultdict(list)
    unmatched_count = 0

    for punch in punches:
        if punch.employee_id is None:
            matched_emp = pin_lookup.get(punch.biometric_pin.strip().lower())
            if matched_emp:
                punch.employee_id = matched_emp.id
            else:
                unmatched_count += 1
                continue
        grouped[(punch.employee_id, punch.punch_time.date())].append(punch)

    created_count = 0
    updated_count = 0

    for (emp_id, att_date), day_punches in grouped.items():
        employee = (
            db.query(Employee)
            .options(joinedload(Employee.shift).joinedload(Shift.timetable))
            .filter(Employee.id == emp_id)
            .first()
        )
        if employee is None:
            continue

        all_day_punches = (
            db.query(BiometricPunchLog)
            .filter(
                BiometricPunchLog.employee_id == emp_id,
                BiometricPunchLog.punch_time >= datetime.combine(att_date, datetime.min.time()),
                BiometricPunchLog.punch_time <= datetime.combine(att_date, datetime.max.time()),
            )
            .order_by(BiometricPunchLog.punch_time.asc())
            .all()
        )
        combined = {p.id: p for p in all_day_punches}
        for p in day_punches:
            combined[p.id] = p

        ordered = sorted(combined.values(), key=lambda x: x.punch_time)
        first_time = ordered[0].punch_time.time().replace(microsecond=0)
        last_time = (
            ordered[-1].punch_time.time().replace(microsecond=0)
            if len(ordered) > 1 and ordered[-1].punch_time != ordered[0].punch_time
            else None
        )

        # Also inspect explicit Check Out punches if there was only 1 punch tagged Check Out
        if last_time is None and len(ordered) == 1 and ordered[0].punch_state.lower() == "check out":
            existing_att = (
                db.query(Attendance)
                .filter(Attendance.employee_id == emp_id, Attendance.attendance_date == att_date)
                .first()
            )
            if existing_att and existing_att.check_in and first_time > existing_att.check_in:
                last_time = first_time
                first_time = existing_att.check_in

        existing_att = (
            db.query(Attendance)
            .filter(Attendance.employee_id == emp_id, Attendance.attendance_date == att_date)
            .first()
        )
        if existing_att and existing_att.is_locked:
            for p in day_punches:
                p.processed_to_attendance = True
            continue

        if existing_att and existing_att.check_in and existing_att.check_in < first_time:
            first_time = existing_att.check_in
        if existing_att and existing_att.check_out and (last_time is None or existing_att.check_out > last_time):
            last_time = existing_att.check_out

        if last_time is not None and last_time <= first_time:
            last_time = None

        metrics = evaluate_shift_metrics(
            employee=employee,
            check_in=first_time,
            check_out=last_time,
            explicit_shift_id=existing_att.shift_id if existing_att else None,
            requested_status="Present",
            db=db,
            allow_auto_status=True,
            attendance_date=att_date,
            paired_punches=[p.punch_time for p in ordered],
        )

        remark_note = f"Synced from biometric device {device.device_name} ({device.serial_number})"
        if existing_att:
            existing_att.check_in = first_time
            existing_att.check_out = last_time
            existing_att.status = metrics["status"]
            existing_att.shift_id = metrics["shift_id"]
            existing_att.device_id = device.id
            existing_att.worked_minutes = metrics["worked_minutes"]
            existing_att.late_minutes = metrics["late_minutes"]
            existing_att.early_out_minutes = metrics["early_out_minutes"]
            existing_att.overtime_minutes = metrics["overtime_minutes"]
            existing_att.is_missed_punch = metrics["is_missed_punch"]
            existing_att.rule_snapshot_json = metrics["rule_snapshot_json"]
            existing_att.source = "Biometric"
            if not existing_att.remarks:
                existing_att.remarks = remark_note
            updated_count += 1
        else:
            db.add(
                Attendance(
                    employee_id=emp_id,
                    attendance_date=att_date,
                    status=metrics["status"],
                    check_in=first_time,
                    check_out=last_time,
                    shift_id=metrics["shift_id"],
                    device_id=device.id,
                    worked_minutes=metrics["worked_minutes"],
                    late_minutes=metrics["late_minutes"],
                    early_out_minutes=metrics["early_out_minutes"],
                    overtime_minutes=metrics["overtime_minutes"],
                    is_missed_punch=metrics["is_missed_punch"],
                    is_manual_punch=False,
                    rule_snapshot_json=metrics["rule_snapshot_json"],
                    source="Biometric",
                    remarks=remark_note,
                )
            )
            created_count += 1

        for p in day_punches:
            p.processed_to_attendance = True

    return {
        "attendance_created": created_count,
        "attendance_updated": updated_count,
        "unmatched_punches": unmatched_count,
    }


def _insert_raw_punches(
    device: BiometricDevice,
    raw_items: list[dict],
    sync_source: str,
    db: Session,
) -> tuple[list[BiometricPunchLog], int]:
    pin_lookup = _build_employee_pin_lookup(db)
    inserted: list[BiometricPunchLog] = []
    duplicate_count = 0

    for item in raw_items:
        pin = str(item["biometric_pin"]).strip()
        punch_time: datetime = item["punch_time"].replace(microsecond=0)

        exists = (
            db.query(BiometricPunchLog)
            .filter(
                BiometricPunchLog.device_id == device.id,
                BiometricPunchLog.biometric_pin == pin,
                BiometricPunchLog.punch_time == punch_time,
            )
            .first()
        )
        if exists:
            duplicate_count += 1
            continue

        matched_emp = pin_lookup.get(pin.lower())
        log = BiometricPunchLog(
            device_id=device.id,
            employee_id=matched_emp.id if matched_emp else None,
            biometric_pin=pin,
            punch_time=punch_time,
            punch_state=item.get("punch_state") or "Check In",
            verify_mode=item.get("verify_mode") or "Fingerprint",
            work_code=item.get("work_code"),
            sync_source=sync_source,
            processed_to_attendance=False,
        )
        db.add(log)
        inserted.append(log)

    db.flush()
    return inserted, duplicate_count


# ---------------------------------------------------------------------------
# Device CRUD & Diagnostics
# ---------------------------------------------------------------------------
@router.get("/", response_model=list[BiometricDeviceResponse])
def list_devices(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    devices = db.query(BiometricDevice).order_by(BiometricDevice.id.desc()).all()
    return [_serialize_device(dev, db) for dev in devices]


@router.post("/", response_model=BiometricDeviceResponse)
def register_device(
    data: BiometricDeviceCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    serial = data.serial_number.strip().upper()
    if db.query(BiometricDevice).filter(BiometricDevice.serial_number == serial).first():
        raise HTTPException(status_code=409, detail="Device serial number is already registered.")

    device = BiometricDevice(
        device_name=data.device_name.strip(),
        serial_number=serial,
        ip_address=data.ip_address.strip(),
        port=data.port,
        branch_area=data.branch_area.strip() if data.branch_area else None,
        device_model=data.device_model.strip(),
        protocol=data.protocol.strip(),
        comm_key=data.comm_key.strip() if data.comm_key else None,
        api_token=secrets.token_urlsafe(24),
        status="Online" if "ADMS" in data.protocol else "Registered",
        heartbeat_interval_sec=data.heartbeat_interval_sec,
        is_active=data.is_active,
        notes=data.notes.strip() if data.notes else None,
    )
    db.add(device)
    db.commit()
    db.refresh(device)
    return _serialize_device(device, db)


@router.get("/punches", response_model=list[BiometricPunchLogResponse])
def list_punch_logs(
    device_id: int | None = None,
    employee_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    processed: bool | None = None,
    limit: int = Query(200, ge=1, le=1000),
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    query = db.query(BiometricPunchLog).options(
        joinedload(BiometricPunchLog.device),
        joinedload(BiometricPunchLog.employee),
    )

    if device_id is not None:
        query = query.filter(BiometricPunchLog.device_id == device_id)
    if employee_id is not None:
        query = query.filter(BiometricPunchLog.employee_id == employee_id)
    if date_from is not None:
        query = query.filter(
            BiometricPunchLog.punch_time >= datetime.combine(date_from, datetime.min.time())
        )
    if date_to is not None:
        query = query.filter(
            BiometricPunchLog.punch_time <= datetime.combine(date_to, datetime.max.time())
        )
    if processed is not None:
        query = query.filter(BiometricPunchLog.processed_to_attendance == processed)

    rows = query.order_by(BiometricPunchLog.punch_time.desc(), BiometricPunchLog.id.desc()).limit(limit).all()
    return [_serialize_punch(r) for r in rows]


@router.post("/iclock/push")
def adms_push_punches(
    payload: AdmsPushRequest,
    x_device_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    """ADMS / Office LAN Bridge endpoint authenticated via device serial + token."""
    device = (
        db.query(BiometricDevice)
        .filter(BiometricDevice.serial_number == payload.serial_number.strip().upper())
        .first()
    )
    if device is None:
        raise HTTPException(status_code=404, detail="Biometric device serial number not found.")

    token = x_device_token or payload.api_token
    if not token or not secrets.compare_digest(token, device.api_token):
        raise HTTPException(status_code=401, detail="Invalid device authentication token.")

    if not device.is_active:
        raise HTTPException(status_code=403, detail="Device is currently disabled.")

    raw_items = [item.model_dump() for item in payload.punches]
    inserted, duplicates = _insert_raw_punches(device, raw_items, "ADMS Push", db)
    summary = _consolidate_punches_to_attendance(inserted, device, db)

    now = _utc_now()
    device.status = "Online"
    device.last_heartbeat_at = now
    device.last_sync_at = now
    db.commit()

    return {
        "device_serial": device.serial_number,
        "received": len(raw_items),
        "inserted_punches": len(inserted),
        "duplicate_punches": duplicates,
        **summary,
    }


@router.put("/{device_id}", response_model=BiometricDeviceResponse)
def update_device(
    device_id: int,
    data: BiometricDeviceCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    device = db.query(BiometricDevice).filter(BiometricDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Biometric device not found.")

    serial = data.serial_number.strip().upper()
    dup = (
        db.query(BiometricDevice)
        .filter(BiometricDevice.id != device_id, BiometricDevice.serial_number == serial)
        .first()
    )
    if dup:
        raise HTTPException(status_code=409, detail="Another device uses this serial number.")

    device.device_name = data.device_name.strip()
    device.serial_number = serial
    device.ip_address = data.ip_address.strip()
    device.port = data.port
    device.branch_area = data.branch_area.strip() if data.branch_area else None
    device.device_model = data.device_model.strip()
    device.protocol = data.protocol.strip()
    if data.comm_key:
        device.comm_key = data.comm_key.strip()
    device.heartbeat_interval_sec = data.heartbeat_interval_sec
    device.is_active = data.is_active
    device.notes = data.notes.strip() if data.notes else None

    db.commit()
    db.refresh(device)
    return _serialize_device(device, db)


@router.delete("/{device_id}")
def delete_device(
    device_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    device = db.query(BiometricDevice).filter(BiometricDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Biometric device not found.")
    db.delete(device)
    db.commit()
    return {"message": "Biometric device removed successfully"}


# ---------------------------------------------------------------------------
# Device Connection Test, Biometric Punch, & Bidirectional Sync
# ---------------------------------------------------------------------------
@router.post("/{device_id}/test-connection")
def test_device_connection(
    device_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    device = db.query(BiometricDevice).filter(BiometricDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Biometric device not found.")

    is_private_ip = False
    try:
        ip_obj = ipaddress.ip_address(device.ip_address.strip())
        is_private_ip = ip_obj.is_private or ip_obj.is_loopback
    except ValueError:
        pass

    reachable = False
    probe_error = None
    try:
        with socket.create_connection((device.ip_address.strip(), device.port), timeout=2.0):
            reachable = True
    except OSError as exc:
        probe_error = str(exc)

    now = _utc_now()
    if reachable:
        device.status = "Online"
        device.last_heartbeat_at = now
        db.commit()
        return {
            "reachable": True,
            "status": "Online",
            "message": f"TCP connection succeeded to {device.ip_address}:{device.port}.",
        }

    if is_private_ip:
        device.status = "Standby (ADMS Push)"
        db.commit()
        return {
            "reachable": False,
            "status": device.status,
            "message": (
                f"{device.ip_address}:{device.port} is on your office private LAN and cannot be dialed directly "
                "from the cloud. Use ADMS Push / Office Bridge with this device's API Token, or upload USB attlog files."
            ),
        }

    device.status = "Offline"
    db.commit()
    return {
        "reachable": False,
        "status": "Offline",
        "message": f"Could not reach {device.ip_address}:{device.port} ({probe_error}).",
    }


@router.post("/{device_id}/punch")
def record_device_punch(
    device_id: int,
    data: DevicePunchCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    """Mark attendance directly through a selected biometric terminal and sync to Attendance."""
    device = db.query(BiometricDevice).filter(BiometricDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Biometric device not found.")
    if not device.is_active:
        raise HTTPException(status_code=400, detail="Device is inactive. Enable it before punching.")

    employee = None
    if data.employee_id is not None:
        employee = db.query(Employee).filter(Employee.id == data.employee_id).first()
    elif data.biometric_pin:
        pin_key = data.biometric_pin.strip()
        employee = (
            db.query(Employee)
            .filter(
                (Employee.biometric_user_id == pin_key)
                | (Employee.employee_id == pin_key)
            )
            .first()
        )

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="No matching employee found for the selected employee or biometric PIN.",
        )

    pin = (data.biometric_pin or employee.biometric_user_id or employee.employee_id).strip()
    if not employee.biometric_user_id:
        employee.biometric_user_id = pin

    punch_dt = (data.punch_time or datetime.now()).replace(microsecond=0)
    log = BiometricPunchLog(
        device_id=device.id,
        employee_id=employee.id,
        biometric_pin=pin,
        punch_time=punch_dt,
        punch_state=data.punch_state,
        verify_mode=data.verify_mode,
        work_code=data.work_code,
        sync_source="Device Terminal",
        processed_to_attendance=False,
    )
    db.add(log)
    db.flush()

    summary = _consolidate_punches_to_attendance([log], device, db)
    now = _utc_now()
    device.status = "Online"
    device.last_heartbeat_at = now
    device.last_sync_at = now
    db.commit()
    db.refresh(log)

    return {
        "message": f"Recorded {data.punch_state} ({data.verify_mode}) for {employee.name}.",
        "punch": _serialize_punch(log),
        **summary,
    }


@router.post("/{device_id}/sync-users")
def sync_users_to_device(
    device_id: int,
    include_all_branches: bool = Query(False),
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    """Push / prepare employee roster for biometric terminal enrollment (assigns missing PINs)."""
    device = db.query(BiometricDevice).filter(BiometricDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Biometric device not found.")

    query = db.query(Employee).options(
        joinedload(Employee.department),
        joinedload(Employee.shift),
    )
    if device.branch_area and not include_all_branches:
        query = query.filter(Employee.branch_area.ilike(device.branch_area.strip()))

    employees = query.order_by(Employee.employee_id.asc()).all()
    assigned_pins = 0
    roster = []
    for emp in employees:
        if not emp.biometric_user_id:
            emp.biometric_user_id = emp.employee_id
            assigned_pins += 1
        roster.append(
            {
                "employee_pk": emp.id,
                "employee_id": emp.employee_id,
                "biometric_pin": emp.biometric_user_id,
                "name": emp.name,
                "department_name": emp.department_name,
                "branch_area": emp.branch_area,
                "shift_name": emp.shift_name,
            }
        )

    device.last_sync_at = _utc_now()
    db.commit()
    return {
        "device_name": device.device_name,
        "synced_count": len(roster),
        "auto_assigned_pins": assigned_pins,
        "users": roster,
    }


@router.get("/{device_id}/export-users")
def export_device_users_csv(
    device_id: int,
    include_all_branches: bool = Query(False),
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    device = db.query(BiometricDevice).filter(BiometricDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Biometric device not found.")

    query = db.query(Employee).options(joinedload(Employee.department))
    if device.branch_area and not include_all_branches:
        query = query.filter(Employee.branch_area.ilike(device.branch_area.strip()))
    employees = query.order_by(Employee.employee_id.asc()).all()

    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["PIN", "Name", "Employee ID", "Department", "Branch / Area", "Privilege"])
    for emp in employees:
        writer.writerow([
            emp.biometric_user_id or emp.employee_id,
            emp.name,
            emp.employee_id,
            emp.department_name or "",
            emp.branch_area or "",
            "0",
        ])

    return StreamingResponse(
        io.BytesIO(out.getvalue().encode("utf-8-sig")),
        media_type="text/csv;charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{device.serial_number}_users.csv"'
        },
    )


@router.post("/{device_id}/sync-logs")
def sync_device_logs_to_attendance(
    device_id: int,
    body: DeviceBatchSyncRequest | None = None,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    """Sync pending biometric transactions (plus optional incoming punches) into Attendance."""
    device = db.query(BiometricDevice).filter(BiometricDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Biometric device not found.")

    inserted_count = 0
    duplicate_count = 0
    if body and body.punches:
        inserted, duplicate_count = _insert_raw_punches(
            device,
            [p.model_dump() for p in body.punches],
            "Device Sync",
            db,
        )
        inserted_count = len(inserted)

    pending = (
        db.query(BiometricPunchLog)
        .filter(
            BiometricPunchLog.device_id == device.id,
            BiometricPunchLog.processed_to_attendance == False,
        )
        .order_by(BiometricPunchLog.punch_time.asc())
        .all()
    )

    summary = _consolidate_punches_to_attendance(pending, device, db)
    now = _utc_now()
    device.last_sync_at = now
    device.last_heartbeat_at = now
    db.commit()

    return {
        "device_name": device.device_name,
        "inserted_punches": inserted_count,
        "duplicate_punches": duplicate_count,
        "processed_punches": len(pending) - summary["unmatched_punches"],
        **summary,
    }


def _parse_punch_datetime(raw_val) -> datetime:
    if isinstance(raw_val, datetime):
        return raw_val.replace(microsecond=0)
    raw = str(raw_val).strip()
    for fmt in (
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%d/%m/%Y %H:%M:%S",
        "%d-%m-%Y %H:%M:%S",
    ):
        try:
            return datetime.strptime(raw, fmt)
        except ValueError:
            continue
    raise ValueError(f"Invalid timestamp '{raw}'")


@router.post("/{device_id}/upload-logs")
async def upload_biometric_log_file(
    device_id: int,
    file: UploadFile = File(...),
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    """Upload ZKTeco USB attlog (.dat / .txt) or CSV / Excel punch export and sync Attendance."""
    device = db.query(BiometricDevice).filter(BiometricDevice.id == device_id).first()
    if device is None:
        raise HTTPException(status_code=404, detail="Biometric device not found.")

    filename = (file.filename or "").lower()
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded log file is empty.")

    parsed_items: list[dict] = []

    if filename.endswith(".dat") or filename.endswith(".txt"):
        text_content = raw_bytes.decode("utf-8-sig", errors="replace")
        for line in text_content.splitlines():
            stripped = line.strip()
            if not stripped:
                continue
            parts = [p.strip() for p in stripped.split("\t")]
            if len(parts) < 2:
                parts = [p.strip() for p in stripped.split(",")]
            if len(parts) < 2:
                continue
            try:
                punch_dt = _parse_punch_datetime(parts[1])
            except ValueError:
                continue
            state_raw = parts[2].lower() if len(parts) > 2 else "0"
            verify_raw = parts[3].lower() if len(parts) > 3 else "1"
            parsed_items.append(
                {
                    "biometric_pin": parts[0],
                    "punch_time": punch_dt,
                    "punch_state": ZK_PUNCH_STATE_MAP.get(state_raw, "Check In"),
                    "verify_mode": ZK_VERIFY_MODE_MAP.get(verify_raw, "Fingerprint"),
                    "work_code": parts[4] if len(parts) > 4 and parts[4] else None,
                }
            )
    elif filename.endswith(".csv"):
        text_content = raw_bytes.decode("utf-8-sig", errors="replace")
        reader = csv.DictReader(io.StringIO(text_content))
        for row in reader:
            norm = {str(k).strip().lower().replace(" ", "_"): v for k, v in row.items() if k}
            pin = str(norm.get("pin") or norm.get("biometric_pin") or norm.get("employee_id") or "").strip()
            ts = norm.get("punch_time") or norm.get("timestamp") or norm.get("time") or norm.get("date_time")
            if not pin or not ts:
                continue
            try:
                punch_dt = _parse_punch_datetime(ts)
            except ValueError:
                continue
            state_raw = str(norm.get("punch_state") or norm.get("status") or "Check In").strip()
            verify_raw = str(norm.get("verify_mode") or norm.get("verify") or "Fingerprint").strip()
            parsed_items.append(
                {
                    "biometric_pin": pin,
                    "punch_time": punch_dt,
                    "punch_state": ZK_PUNCH_STATE_MAP.get(state_raw.lower(), state_raw or "Check In"),
                    "verify_mode": ZK_VERIFY_MODE_MAP.get(verify_raw.lower(), verify_raw or "Fingerprint"),
                    "work_code": str(norm.get("work_code") or "").strip() or None,
                }
            )
    elif filename.endswith(".xlsx") or filename.endswith(".xlsm"):
        wb = load_workbook(io.BytesIO(raw_bytes), data_only=True)
        ws = wb.active
        all_rows = list(ws.iter_rows(values_only=True))
        if all_rows:
            headers = [str(h or "").strip().lower().replace(" ", "_") for h in all_rows[0]]
            for vals in all_rows[1:]:
                if not vals:
                    continue
                row = {headers[i]: vals[i] for i in range(min(len(headers), len(vals)))}
                pin = str(row.get("pin") or row.get("biometric_pin") or row.get("employee_id") or "").strip()
                ts = row.get("punch_time") or row.get("timestamp") or row.get("time") or row.get("date_time")
                if not pin or not ts:
                    continue
                try:
                    punch_dt = _parse_punch_datetime(ts)
                except ValueError:
                    continue
                state_raw = str(row.get("punch_state") or row.get("status") or "Check In").strip()
                verify_raw = str(row.get("verify_mode") or row.get("verify") or "Fingerprint").strip()
                parsed_items.append(
                    {
                        "biometric_pin": pin,
                        "punch_time": punch_dt,
                        "punch_state": ZK_PUNCH_STATE_MAP.get(state_raw.lower(), state_raw or "Check In"),
                        "verify_mode": ZK_VERIFY_MODE_MAP.get(verify_raw.lower(), verify_raw or "Fingerprint"),
                        "work_code": str(row.get("work_code") or "").strip() or None,
                    }
                )
    else:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file format. Upload a ZKTeco .dat/.txt log, .csv, or .xlsx file.",
        )

    if not parsed_items:
        raise HTTPException(status_code=400, detail="No valid biometric punch rows were found in the file.")

    inserted, duplicate_count = _insert_raw_punches(device, parsed_items, "Log File Upload", db)
    summary = _consolidate_punches_to_attendance(inserted, device, db)

    now = _utc_now()
    device.status = "Online"
    device.last_sync_at = now
    device.last_heartbeat_at = now
    db.commit()

    return {
        "total_parsed": len(parsed_items),
        "inserted_punches": len(inserted),
        "duplicate_punches": duplicate_count,
        **summary,
    }

