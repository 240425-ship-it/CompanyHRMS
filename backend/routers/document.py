from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from backend.database.connection import get_db
from backend.models.document import EmployeeDocument
from backend.models.employee import Employee
from backend.routers.user import ensure_self_or_hr, get_current_user, require_roles
from backend.schemas.document import DocumentCreate, DocumentResponse


router = APIRouter(
    prefix="/documents",
    tags=["Employee Documents"],
)


def _classify_expiry(expiry_date: date) -> tuple[int, str]:
    """Return (days_remaining, status_label) relative to today."""
    days = (expiry_date - date.today()).days
    if days < 0:
        return days, "Expired"
    if days <= 30:
        return days, "Expiring Soon"
    if days <= 90:
        return days, "Upcoming"
    return days, "Valid"


def _serialize_document(doc: EmployeeDocument) -> dict:
    days_remaining, expiry_status = _classify_expiry(doc.expiry_date)
    emp = doc.employee
    return {
        "id": doc.id,
        "employee_id": doc.employee_id,
        "document_type": doc.document_type,
        "document_number": doc.document_number,
        "issue_date": doc.issue_date,
        "expiry_date": doc.expiry_date,
        "notes": doc.notes,
        "employee_code": emp.employee_id if emp else None,
        "employee_name": emp.name if emp else None,
        "department_name": emp.department_name if emp else None,
        "days_remaining": days_remaining,
        "expiry_status": expiry_status,
    }


def _normalize_doc_payload(data: DocumentCreate) -> dict:
    payload = data.model_dump()
    payload["document_type"] = payload["document_type"].strip()
    for field in ("document_number", "notes"):
        val = payload.get(field)
        if isinstance(val, str) and not val.strip():
            payload[field] = None
    return payload


@router.get("/", response_model=list[DocumentResponse])
def get_all_documents(
    status: str | None = Query(None),
    document_type: str | None = Query(None),
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    query = (
        db.query(EmployeeDocument)
        .options(joinedload(EmployeeDocument.employee).joinedload(Employee.department))
        .order_by(EmployeeDocument.expiry_date.asc(), EmployeeDocument.id.asc())
    )

    if document_type:
        query = query.filter(EmployeeDocument.document_type == document_type)

    rows = [_serialize_document(doc) for doc in query.all()]

    if status:
        rows = [row for row in rows if row["expiry_status"].lower() == status.lower()]

    return rows


@router.get("/summary")
def get_documents_summary(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    docs = db.query(EmployeeDocument.expiry_date).all()
    expired = 0
    expiring_30 = 0
    expiring_60 = 0
    expiring_90 = 0
    valid = 0

    for (expiry_date,) in docs:
        days = (expiry_date - date.today()).days
        if days < 0:
            expired += 1
        elif days <= 30:
            expiring_30 += 1
        elif days <= 60:
            expiring_60 += 1
        elif days <= 90:
            expiring_90 += 1
        else:
            valid += 1

    return {
        "total": len(docs),
        "expired": expired,
        "expiring_30": expiring_30,
        "expiring_60": expiring_60,
        "expiring_90": expiring_90,
        "valid": valid,
    }


@router.get("/employee/{employee_id}", response_model=list[DocumentResponse])
def get_employee_documents(
    employee_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ensure_self_or_hr(current_user, employee_id)

    employee = db.query(Employee).filter(Employee.id == employee_id).first()
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    docs = (
        db.query(EmployeeDocument)
        .options(joinedload(EmployeeDocument.employee).joinedload(Employee.department))
        .filter(EmployeeDocument.employee_id == employee_id)
        .order_by(EmployeeDocument.expiry_date.asc())
        .all()
    )
    return [_serialize_document(doc) for doc in docs]


@router.post("/", response_model=DocumentResponse)
def create_document(
    data: DocumentCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    employee = db.query(Employee).filter(Employee.id == data.employee_id).first()
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    doc = EmployeeDocument(**_normalize_doc_payload(data))
    db.add(doc)
    db.commit()
    db.refresh(doc)

    loaded = (
        db.query(EmployeeDocument)
        .options(joinedload(EmployeeDocument.employee).joinedload(Employee.department))
        .filter(EmployeeDocument.id == doc.id)
        .first()
    )
    return _serialize_document(loaded)


@router.put("/{document_id}", response_model=DocumentResponse)
def update_document(
    document_id: int,
    data: DocumentCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    doc = db.query(EmployeeDocument).filter(EmployeeDocument.id == document_id).first()
    if doc is None:
        raise HTTPException(status_code=404, detail="Document record not found")

    employee = db.query(Employee).filter(Employee.id == data.employee_id).first()
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    for key, value in _normalize_doc_payload(data).items():
        setattr(doc, key, value)

    db.commit()

    loaded = (
        db.query(EmployeeDocument)
        .options(joinedload(EmployeeDocument.employee).joinedload(Employee.department))
        .filter(EmployeeDocument.id == doc.id)
        .first()
    )
    return _serialize_document(loaded)


@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    doc = db.query(EmployeeDocument).filter(EmployeeDocument.id == document_id).first()
    if doc is None:
        raise HTTPException(status_code=404, detail="Document record not found")

    db.delete(doc)
    db.commit()
    return {"message": "Document record deleted successfully"}

