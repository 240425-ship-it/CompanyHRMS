import csv
import io
import re
from datetime import date, datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from backend.database.connection import get_db
from backend.models.department import Department
from backend.models.document import EmployeeDocument
from backend.models.employee import Employee
from backend.models.organization import Branch, Position
from backend.models.shift import Shift
from backend.routers.user import require_roles
from backend.schemas.employee import (
    BulkImportRowError,
    EmployeeBulkImportResult,
    EmployeeCreate,
    EmployeeResponse,
)


router = APIRouter(
    prefix="/employees",
    tags=["Employees"],
    dependencies=[Depends(require_roles("Admin", "HR"))],
)

EMAIL_REGEX = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")

HEADER_ALIASES = {
    "employee_id": "employee_id",
    "emp_id": "employee_id",
    "employee_code": "employee_id",
    "emp_code": "employee_id",
    "code": "employee_id",
    "name": "name",
    "full_name": "name",
    "employee_name": "name",
    "email_address": "email_address",
    "work_email": "email_address",
    "email": "email_address",
    "phone_no": "phone_no",
    "phone_number": "phone_no",
    "phone": "phone_no",
    "mobile": "phone_no",
    "department": "department_name",
    "department_name": "department_name",
    "dept": "department_name",
    "position": "position_name",
    "designation": "position_name",
    "job_title": "position_name",
    "position_name": "position_name",
    "position_designation": "position_name",
    "designation_position": "position_name",
    "branch_area": "branch_area",
    "branch": "branch_area",
    "area": "branch_area",
    "location": "branch_area",
    "employee_type": "employee_type",
    "employment_type": "employee_type",
    "joining_date": "joining_date",
    "date_of_joining": "joining_date",
    "join_date": "joining_date",
    "gender": "gender",
    "nationality": "nationality",
    "date_of_birth": "date_of_birth",
    "dob": "date_of_birth",
    "birth_date": "date_of_birth",
    "emergency_contact_name": "emergency_contact_name",
    "emergency_contact": "emergency_contact_name",
    "emergency_contact_relation": "emergency_contact_relation",
    "emergency_relation": "emergency_contact_relation",
    "emergency_contact_phone": "emergency_contact_phone",
    "emergency_phone": "emergency_contact_phone",
    "national_id": "national_id",
    "id_number": "national_id",
    "iqama_id": "national_id",
    "id_expiry_date": "id_expiry_date",
    "id_expiry": "id_expiry_date",
    "id_expiry_date_yyyy_mm_dd": "id_expiry_date",
    "national_id_expiry": "id_expiry_date",
    "passport_number": "passport_number",
    "passport_no": "passport_number",
    "passport": "passport_number",
    "reporting_manager_id": "reporting_manager_ref",
    "reporting_manager_code": "reporting_manager_ref",
    "reporting_manager": "reporting_manager_ref",
    "manager": "reporting_manager_ref",
    "manager_id": "reporting_manager_ref",
    "biometric_user_id": "biometric_user_id",
    "biometric_pin": "biometric_user_id",
    "device_pin": "biometric_user_id",
    "pin": "biometric_user_id",
    "shift": "shift_name",
    "shift_name": "shift_name",
    "shift_code": "shift_name",
    "basic_salary": "basic_salary",
    "salary": "basic_salary",
    "allowances": "allowances",
    "allowance": "allowances",
    "default_deductions": "default_deductions",
    "deductions": "default_deductions",
    "deduction": "default_deductions",
    "national_address": "national_address",
    "local_address": "local_address",
    "home_address": "home_address",
    "permanent_address": "home_address",
}


def _employee_query(db: Session):
    return db.query(Employee).options(
        joinedload(Employee.department),
        joinedload(Employee.position),
        joinedload(Employee.branch),
        joinedload(Employee.reporting_manager),
        joinedload(Employee.shift),
    )


def _normalize_employee_payload(employee_data: EmployeeCreate, db: Session) -> dict:
    """Trim required identifiers, sync linked Position/Branch names, and normalize optional values."""
    payload = employee_data.model_dump()
    payload["employee_id"] = payload["employee_id"].strip()
    payload["name"] = payload["name"].strip()
    payload["email_address"] = payload["email_address"].strip().lower()
    optional_fields = (
        "phone_no",
        "national_id",
        "national_address",
        "passport_number",
        "local_address",
        "home_address",
        "branch_area",
        "designation",
        "employee_type",
        "gender",
        "nationality",
        "emergency_contact_name",
        "emergency_contact_relation",
        "emergency_contact_phone",
        "biometric_user_id",
    )
    for field in optional_fields:
        if isinstance(payload.get(field), str):
            trimmed = payload[field].strip()
            payload[field] = trimmed if trimmed else None

    if payload.get("position_id") is not None:
        pos = db.query(Position).filter(Position.id == payload["position_id"]).first()
        if pos is None:
            raise HTTPException(status_code=404, detail="Position not found")
        payload["designation"] = pos.position_name

    if payload.get("branch_id") is not None:
        br = db.query(Branch).filter(Branch.id == payload["branch_id"]).first()
        if br is None:
            raise HTTPException(status_code=404, detail="Branch / Area not found")
        if not payload.get("branch_area"):
            payload["branch_area"] = br.branch_name

    for numeric_field in ("basic_salary", "allowances", "default_deductions"):
        val = payload.get(numeric_field)
        payload[numeric_field] = Decimal(str(val or 0))

    return payload


def _validate_department(department_id: int | None, db: Session) -> None:
    if department_id is None:
        return
    department = db.query(Department).filter(Department.id == department_id).first()
    if department is None:
        raise HTTPException(status_code=404, detail="Department not found")


def _validate_shift(shift_id: int | None, db: Session) -> None:
    if shift_id is None:
        return
    shift = db.query(Shift).filter(Shift.id == shift_id).first()
    if shift is None:
        raise HTTPException(status_code=404, detail="Shift not found")


def _validate_reporting_manager(
    reporting_manager_id: int | None,
    db: Session,
    self_id: int | None = None,
) -> None:
    if reporting_manager_id is None:
        return
    if self_id is not None and reporting_manager_id == self_id:
        raise HTTPException(
            status_code=400,
            detail="An employee cannot be assigned as their own reporting manager.",
        )
    manager = db.query(Employee).filter(Employee.id == reporting_manager_id).first()
    if manager is None:
        raise HTTPException(status_code=404, detail="Reporting manager not found")


def _sync_national_id_document(employee: Employee, db: Session) -> None:
    """Keep a matching National ID expiry entry synced in EmployeeDocument."""
    if not employee.id_expiry_date:
        return
    existing_doc = (
        db.query(EmployeeDocument)
        .filter(
            EmployeeDocument.employee_id == employee.id,
            EmployeeDocument.document_type == "National ID",
        )
        .first()
    )
    if existing_doc:
        existing_doc.expiry_date = employee.id_expiry_date
        if employee.national_id:
            existing_doc.document_number = employee.national_id
    else:
        db.add(
            EmployeeDocument(
                employee_id=employee.id,
                document_type="National ID",
                document_number=employee.national_id,
                expiry_date=employee.id_expiry_date,
                notes="Synced from employee profile ID expiry date",
            )
        )


def check_duplicate_employee(
    payload: dict,
    db: Session,
    exclude_id: int | None = None,
):
    unique_fields = [
        ("employee_id", "Employee ID"),
        ("email_address", "Email address"),
        ("national_id", "National ID"),
        ("passport_number", "Passport number"),
        ("biometric_user_id", "Biometric User ID / PIN"),
    ]

    for field, label in unique_fields:
        value = payload.get(field)
        if not value:
            continue

        query = db.query(Employee).filter(getattr(Employee, field) == value)

        if exclude_id is not None:
            query = query.filter(Employee.id != exclude_id)

        if query.first():
            raise HTTPException(
                status_code=409,
                detail=f"{label} already exists",
            )


def _normalize_header_key(raw: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "_", str(raw or "").strip().lower()).strip("_")
    return HEADER_ALIASES.get(cleaned, cleaned)


def _parse_excel_date(value) -> date | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    raw = str(value).strip()
    if not raw:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%m/%d/%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Invalid date format '{raw}' (use YYYY-MM-DD)")


def _parse_float_amount(value, default: float = 0.0) -> float:
    if value is None or str(value).strip() == "":
        return default
    cleaned = str(value).replace(",", "").strip()
    parsed = float(cleaned)
    if parsed < 0:
        raise ValueError("Salary amounts cannot be negative")
    return parsed


@router.post("/", response_model=EmployeeResponse)
def create_employee(
    employee: EmployeeCreate,
    db: Session = Depends(get_db),
):
    payload = _normalize_employee_payload(employee, db)
    _validate_department(payload.get("department_id"), db)
    _validate_shift(payload.get("shift_id"), db)
    _validate_reporting_manager(payload.get("reporting_manager_id"), db)
    check_duplicate_employee(payload, db)

    new_employee = Employee(**payload)

    db.add(new_employee)
    db.flush()
    _sync_national_id_document(new_employee, db)
    db.commit()

    return (
        _employee_query(db)
        .filter(Employee.id == new_employee.id)
        .first()
    )


@router.get("/", response_model=list[EmployeeResponse])
def get_employees(
    department_id: int | None = None,
    position_id: int | None = None,
    branch_id: int | None = None,
    branch_area: str | None = None,
    page: int = Query(1, ge=1),
    limit: int | None = Query(None, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    query = _employee_query(db)

    if department_id is not None:
        _validate_department(department_id, db)
        query = query.filter(Employee.department_id == department_id)
    if position_id is not None:
        query = query.filter(Employee.position_id == position_id)
    if branch_id is not None:
        query = query.filter(Employee.branch_id == branch_id)
    if branch_area:
        query = query.filter(Employee.branch_area.ilike(f"%{branch_area.strip()}%"))

    query = query.order_by(Employee.id.desc())
    if limit is not None:
        query = query.offset((page - 1) * limit).limit(limit)

    return query.all()


@router.get("/search", response_model=list[EmployeeResponse])
def search_employees(
    keyword: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
):
    search_term = f"%{keyword}%"

    return _employee_query(db).filter(
        (Employee.name.ilike(search_term))
        | (Employee.employee_id.ilike(search_term))
        | (Employee.email_address.ilike(search_term))
        | (Employee.branch_area.ilike(search_term))
        | (Employee.designation.ilike(search_term))
        | (Employee.biometric_user_id.ilike(search_term))
    ).all()


@router.get("/import/template")
def download_import_template(db: Session = Depends(get_db)):
    wb = Workbook()
    ws = wb.active
    ws.title = "Employees"

    headers = [
        "Employee ID",
        "Full Name",
        "Work Email",
        "Phone Number",
        "Department",
        "Position / Designation",
        "Branch / Area",
        "Employee Type",
        "Joining Date",
        "Gender",
        "Nationality",
        "Date of Birth",
        "National ID",
        "ID Expiry Date",
        "Passport Number",
        "Reporting Manager ID",
        "Biometric PIN",
        "Shift Name",
        "Basic Salary",
        "Allowances",
        "Default Deductions",
        "Emergency Contact Name",
        "Emergency Relation",
        "Emergency Phone",
        "National Address",
        "Local Address",
        "Home Address",
    ]
    ws.append(headers)

    header_fill = PatternFill(start_color="0F766E", end_color="0F766E", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")
        ws.column_dimensions[cell.column_letter].width = 22

    ws.append([
        "EMP-0101",
        "Aarav Sharma",
        "aarav.sharma@company.com",
        "+91 9876543210",
        "Engineering",
        "Software Engineer",
        "Head Office",
        "Full-Time",
        "2026-01-15",
        "Male",
        "Indian",
        "1996-05-12",
        "ID-902184",
        "2028-12-31",
        "P4819201",
        "",
        "101",
        "",
        45000,
        6000,
        2000,
        "Priya Sharma",
        "Spouse",
        "+91 9811122233",
        "Sector 44, Gurugram",
        "Flat 12B, MG Road",
        "Jaipur, Rajasthan",
    ])

    notes = wb.create_sheet("Instructions")
    notes.append(["Field", "Requirement & Format Notes"])
    instructions = [
        ("Employee ID", "Required & unique (e.g., EMP-0101)"),
        ("Full Name", "Required"),
        ("Work Email", "Required & unique valid email address"),
        ("Department", "Existing department name (or auto-created if enabled)"),
        ("Position / Designation", "Job title / designation (auto-created in Positions if missing)"),
        ("Branch / Area", "Branch or worksite area (auto-created in Branch / Area if missing)"),
        ("Employee Type", "Full-Time, Part-Time, Contract, Intern, or Probation"),
        ("Joining Date / Date of Birth / ID Expiry Date", "YYYY-MM-DD format"),
        ("Reporting Manager ID", "Optional Employee ID of the manager (e.g., EMP-0001)"),
        ("Biometric PIN", "Optional device user PIN matching your ZKTeco / biometric terminal"),
        ("Shift Name", "Optional shift name or shift code defined in Attendance > Shift"),
        ("Basic Salary / Allowances / Default Deductions", "Numeric values >= 0 used as defaults in Payroll"),
    ]
    for row in instructions:
        notes.append(list(row))

    depts = db.query(Department.department_name).order_by(Department.department_name.asc()).all()
    positions = db.query(Position.position_name).order_by(Position.position_name.asc()).all()
    branches = db.query(Branch.branch_name).order_by(Branch.branch_name.asc()).all()
    shifts = db.query(Shift.shift_name, Shift.shift_code).order_by(Shift.shift_name.asc()).all()
    if depts:
        notes.append(["", ""])
        notes.append(["Existing Departments", ", ".join(d[0] for d in depts)])
    if positions:
        notes.append(["Existing Positions", ", ".join(p[0] for p in positions)])
    if branches:
        notes.append(["Existing Branches", ", ".join(b[0] for b in branches)])
    if shifts:
        notes.append(["Existing Shifts", ", ".join(f"{name} ({code})" for name, code in shifts)])
    notes.column_dimensions["A"].width = 38
    notes.column_dimensions["B"].width = 72

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="employee_import_template.xlsx"'},
    )


@router.get("/export/xlsx")
def export_employees_excel(
    department_id: int | None = None,
    position_id: int | None = None,
    branch_id: int | None = None,
    branch_area: str | None = None,
    db: Session = Depends(get_db),
):
    query = _employee_query(db)
    if department_id is not None:
        query = query.filter(Employee.department_id == department_id)
    if position_id is not None:
        query = query.filter(Employee.position_id == position_id)
    if branch_id is not None:
        query = query.filter(Employee.branch_id == branch_id)
    if branch_area:
        query = query.filter(Employee.branch_area.ilike(f"%{branch_area.strip()}%"))
    employees = query.order_by(Employee.employee_id.asc()).all()

    wb = Workbook()
    ws = wb.active
    ws.title = "Employee Directory"
    headers = [
        "Employee ID",
        "Full Name",
        "Work Email",
        "Phone Number",
        "Department",
        "Designation / Position",
        "Branch / Area",
        "Employee Type",
        "Joining Date",
        "Gender",
        "Nationality",
        "Date of Birth",
        "Reporting Manager",
        "Shift",
        "Biometric PIN",
        "National ID",
        "ID Expiry Date",
        "Passport Number",
        "Basic Salary",
        "Allowances",
        "Default Deductions",
        "Emergency Contact",
        "Emergency Relation",
        "Emergency Phone",
        "Local Address",
        "Home Address",
    ]
    ws.append(headers)
    for cell in ws[1]:
        cell.fill = PatternFill(start_color="0F766E", end_color="0F766E", fill_type="solid")
        cell.font = Font(color="FFFFFF", bold=True)
        ws.column_dimensions[cell.column_letter].width = 20

    for emp in employees:
        ws.append([
            emp.employee_id,
            emp.name,
            emp.email_address,
            emp.phone_no or "",
            emp.department_name or "",
            emp.position_name or "",
            emp.branch_name or "",
            emp.employee_type or "",
            emp.joining_date.isoformat() if emp.joining_date else "",
            emp.gender or "",
            emp.nationality or "",
            emp.date_of_birth.isoformat() if emp.date_of_birth else "",
            f"{emp.reporting_manager_name} ({emp.reporting_manager_code})" if emp.reporting_manager_name else "",
            emp.shift_name or "",
            emp.biometric_user_id or "",
            emp.national_id or "",
            emp.id_expiry_date.isoformat() if emp.id_expiry_date else "",
            emp.passport_number or "",
            float(emp.basic_salary or 0),
            float(emp.allowances or 0),
            float(emp.default_deductions or 0),
            emp.emergency_contact_name or "",
            emp.emergency_contact_relation or "",
            emp.emergency_contact_phone or "",
            emp.local_address or "",
            emp.home_address or "",
        ])

    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="employees_directory.xlsx"'},
    )


@router.post("/import", response_model=EmployeeBulkImportResult)
async def bulk_import_employees(
    file: UploadFile = File(...),
    update_existing: bool = Form(False),
    create_missing_departments: bool = Form(True),
    db: Session = Depends(get_db),
):
    filename = (file.filename or "").lower()
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    raw_rows: list[tuple[int, dict]] = []

    if filename.endswith(".csv"):
        try:
            text_data = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            text_data = raw_bytes.decode("latin-1")
        reader = csv.DictReader(io.StringIO(text_data))
        if not reader.fieldnames:
            raise HTTPException(status_code=400, detail="CSV file is missing a header row.")
        for row_num, row in enumerate(reader, start=2):
            mapped = {_normalize_header_key(k): v for k, v in row.items() if k is not None}
            raw_rows.append((row_num, mapped))
    elif filename.endswith(".xlsx") or filename.endswith(".xlsm"):
        try:
            wb = load_workbook(io.BytesIO(raw_bytes), data_only=True)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid Excel workbook: {exc}")
        ws = wb.active
        all_rows = list(ws.iter_rows(values_only=True))
        if not all_rows:
            raise HTTPException(status_code=400, detail="Excel sheet is empty.")
        headers = [_normalize_header_key(h) for h in all_rows[0]]
        for row_num, values in enumerate(all_rows[1:], start=2):
            if values is None or all(v is None or str(v).strip() == "" for v in values):
                continue
            mapped = {}
            for idx, col_key in enumerate(headers):
                if col_key and idx < len(values):
                    mapped[col_key] = values[idx]
            raw_rows.append((row_num, mapped))
    else:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file format. Please upload an .xlsx or .csv file.",
        )

    if not raw_rows:
        raise HTTPException(status_code=400, detail="No employee data rows found in file.")

    dept_by_name = {d.department_name.strip().lower(): d for d in db.query(Department).all()}
    pos_by_name = {p.position_name.strip().lower(): p for p in db.query(Position).all()}
    branch_by_name = {b.branch_name.strip().lower(): b for b in db.query(Branch).all()}
    shift_by_key = {}
    for sh in db.query(Shift).all():
        shift_by_key[sh.shift_name.strip().lower()] = sh
        shift_by_key[sh.shift_code.strip().lower()] = sh

    created_count = 0
    updated_count = 0
    skipped_count = 0
    errors: list[BulkImportRowError] = []
    pending_manager_links: list[tuple[int, str, int, str]] = []

    for row_num, row in raw_rows:
        emp_code = str(row.get("employee_id") or "").strip()
        full_name = str(row.get("name") or "").strip()
        email = str(row.get("email_address") or "").strip().lower()

        if not emp_code or not full_name or not email:
            skipped_count += 1
            errors.append(
                BulkImportRowError(
                    row=row_num,
                    employee_id=emp_code or None,
                    reason="Employee ID, Full Name, and Work Email are required.",
                )
            )
            continue

        if not EMAIL_REGEX.match(email):
            skipped_count += 1
            errors.append(
                BulkImportRowError(
                    row=row_num,
                    employee_id=emp_code,
                    reason=f"Invalid email address '{email}'.",
                )
            )
            continue

        try:
            id_expiry = _parse_excel_date(row.get("id_expiry_date"))
            joining_date = _parse_excel_date(row.get("joining_date"))
            date_of_birth = _parse_excel_date(row.get("date_of_birth"))
            basic_salary = _parse_float_amount(row.get("basic_salary"), 0.0)
            allowances = _parse_float_amount(row.get("allowances"), 0.0)
            default_deductions = _parse_float_amount(row.get("default_deductions"), 0.0)
        except ValueError as exc:
            skipped_count += 1
            errors.append(
                BulkImportRowError(row=row_num, employee_id=emp_code, reason=str(exc))
            )
            continue

        dept_id = None
        dept_name_raw = str(row.get("department_name") or "").strip()
        if dept_name_raw:
            dept_obj = dept_by_name.get(dept_name_raw.lower())
            if dept_obj is None and create_missing_departments:
                short_code = re.sub(r"[^A-Z0-9]", "", dept_name_raw.upper())[:6] or "DEPT"
                dept_code = f"{short_code}-{len(dept_by_name) + 1}"
                while db.query(Department).filter(Department.department_id == dept_code).first():
                    dept_code = f"{short_code}-{len(dept_by_name) + 10}"
                dept_obj = Department(
                    department_id=dept_code,
                    department_name=dept_name_raw,
                    description="Auto-created during Excel employee import",
                )
                db.add(dept_obj)
                db.flush()
                dept_by_name[dept_name_raw.lower()] = dept_obj
            if dept_obj is None:
                skipped_count += 1
                errors.append(
                    BulkImportRowError(
                        row=row_num,
                        employee_id=emp_code,
                        reason=f"Department '{dept_name_raw}' does not exist.",
                    )
                )
                continue
            dept_id = dept_obj.id

        position_id = None
        pos_raw = str(row.get("position_name") or "").strip()
        if pos_raw:
            pos_obj = pos_by_name.get(pos_raw.lower())
            if pos_obj is None and create_missing_departments:
                short_code = re.sub(r"[^A-Z0-9]", "", pos_raw.upper())[:6] or "POS"
                pos_code = f"{short_code}-{len(pos_by_name) + 1}"
                while db.query(Position).filter(Position.position_id == pos_code).first():
                    pos_code = f"{short_code}-{len(pos_by_name) + 10}"
                pos_obj = Position(
                    position_id=pos_code,
                    position_name=pos_raw,
                    description="Auto-created during Excel employee import",
                )
                db.add(pos_obj)
                db.flush()
                pos_by_name[pos_raw.lower()] = pos_obj
            if pos_obj:
                position_id = pos_obj.id

        branch_id = None
        branch_raw = str(row.get("branch_area") or "").strip()
        if branch_raw:
            br_obj = branch_by_name.get(branch_raw.lower())
            if br_obj is None and create_missing_departments:
                short_code = re.sub(r"[^A-Z0-9]", "", branch_raw.upper())[:6] or "BR"
                br_code = f"{short_code}-{len(branch_by_name) + 1}"
                while db.query(Branch).filter(Branch.branch_code == br_code).first():
                    br_code = f"{short_code}-{len(branch_by_name) + 10}"
                br_obj = Branch(
                    branch_code=br_code,
                    branch_name=branch_raw,
                    description="Auto-created during Excel employee import",
                )
                db.add(br_obj)
                db.flush()
                branch_by_name[branch_raw.lower()] = br_obj
            if br_obj:
                branch_id = br_obj.id

        shift_id = None
        shift_raw = str(row.get("shift_name") or "").strip()
        if shift_raw:
            shift_obj = shift_by_key.get(shift_raw.lower())
            if shift_obj is None:
                skipped_count += 1
                errors.append(
                    BulkImportRowError(
                        row=row_num,
                        employee_id=emp_code,
                        reason=f"Shift '{shift_raw}' not found. Create it in Attendance > Shift first.",
                    )
                )
                continue
            shift_id = shift_obj.id

        def _clean_opt(val):
            s = str(val).strip() if val is not None else ""
            return s if s else None

        payload = {
            "employee_id": emp_code,
            "name": full_name,
            "email_address": email,
            "phone_no": _clean_opt(row.get("phone_no")),
            "national_id": _clean_opt(row.get("national_id")),
            "id_expiry_date": id_expiry,
            "national_address": _clean_opt(row.get("national_address")),
            "passport_number": _clean_opt(row.get("passport_number")),
            "local_address": _clean_opt(row.get("local_address")),
            "home_address": _clean_opt(row.get("home_address")),
            "branch_area": branch_raw or None,
            "branch_id": branch_id,
            "position_id": position_id,
            "designation": pos_raw or None,
            "employee_type": _clean_opt(row.get("employee_type")) or "Full-Time",
            "joining_date": joining_date,
            "gender": _clean_opt(row.get("gender")),
            "nationality": _clean_opt(row.get("nationality")),
            "date_of_birth": date_of_birth,
            "emergency_contact_name": _clean_opt(row.get("emergency_contact_name")),
            "emergency_contact_relation": _clean_opt(row.get("emergency_contact_relation")),
            "emergency_contact_phone": _clean_opt(row.get("emergency_contact_phone")),
            "biometric_user_id": _clean_opt(row.get("biometric_user_id")),
            "basic_salary": Decimal(str(basic_salary)),
            "allowances": Decimal(str(allowances)),
            "default_deductions": Decimal(str(default_deductions)),
            "department_id": dept_id,
            "shift_id": shift_id,
        }

        existing = db.query(Employee).filter(Employee.employee_id == emp_code).first()
        if existing and not update_existing:
            skipped_count += 1
            errors.append(
                BulkImportRowError(
                    row=row_num,
                    employee_id=emp_code,
                    reason="Employee ID already exists (enable 'Update existing' to overwrite).",
                )
            )
            continue

        try:
            check_duplicate_employee(
                payload,
                db,
                exclude_id=existing.id if existing else None,
            )
        except HTTPException as exc:
            skipped_count += 1
            errors.append(
                BulkImportRowError(row=row_num, employee_id=emp_code, reason=exc.detail)
            )
            continue

        if existing:
            for k, v in payload.items():
                setattr(existing, k, v)
            db.flush()
            _sync_national_id_document(existing, db)
            target_emp = existing
            updated_count += 1
        else:
            target_emp = Employee(**payload)
            db.add(target_emp)
            db.flush()
            _sync_national_id_document(target_emp, db)
            created_count += 1

        manager_ref = _clean_opt(row.get("reporting_manager_ref"))
        if manager_ref:
            pending_manager_links.append((row_num, emp_code, target_emp.id, manager_ref))

    all_emps = db.query(Employee).all()
    emp_by_code = {e.employee_id.strip().lower(): e for e in all_emps}
    emp_by_name = {e.name.strip().lower(): e for e in all_emps}

    for row_num, emp_code, emp_pk, manager_ref in pending_manager_links:
        ref_key = manager_ref.lower()
        manager = emp_by_code.get(ref_key) or emp_by_name.get(ref_key)
        if manager is None or manager.id == emp_pk:
            errors.append(
                BulkImportRowError(
                    row=row_num,
                    employee_id=emp_code,
                    reason=f"Reporting manager '{manager_ref}' could not be linked (not found or self-reference).",
                )
            )
            continue
        target = db.query(Employee).filter(Employee.id == emp_pk).first()
        if target:
            target.reporting_manager_id = manager.id

    db.commit()

    return EmployeeBulkImportResult(
        total_rows=len(raw_rows),
        created_count=created_count,
        updated_count=updated_count,
        skipped_count=skipped_count,
        errors=errors,
    )


@router.get("/{employee_id}", response_model=EmployeeResponse)
def get_employee(
    employee_id: int,
    db: Session = Depends(get_db),
):
    employee = _employee_query(db).filter(Employee.id == employee_id).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    return employee


@router.put("/{employee_id}", response_model=EmployeeResponse)
def update_employee(
    employee_id: int,
    employee_data: EmployeeCreate,
    db: Session = Depends(get_db),
):
    employee = db.query(Employee).filter(Employee.id == employee_id).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    payload = _normalize_employee_payload(employee_data, db)
    _validate_department(payload.get("department_id"), db)
    _validate_shift(payload.get("shift_id"), db)
    _validate_reporting_manager(payload.get("reporting_manager_id"), db, self_id=employee_id)
    check_duplicate_employee(payload, db, exclude_id=employee_id)

    for key, value in payload.items():
        setattr(employee, key, value)

    db.flush()
    _sync_national_id_document(employee, db)
    db.commit()

    return _employee_query(db).filter(Employee.id == employee_id).first()


@router.delete("/{employee_id}")
def delete_employee(
    employee_id: int,
    db: Session = Depends(get_db),
):
    employee = db.query(Employee).filter(Employee.id == employee_id).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    try:
        db.delete(employee)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Cannot delete employee while linked attendance, leave, payroll, or user records exist.",
        )

    return {"message": "Employee deleted successfully"}
