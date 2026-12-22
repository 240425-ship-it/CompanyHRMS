
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import date

from backend.database.connection import get_db
from backend.models.leave import Leave
from backend.models.employee import Employee
from backend.routers.user import ensure_self_or_hr, get_current_user, require_roles
from backend.schemas.leave import LeaveCreate, LeaveResponse


router = APIRouter(
    prefix="/leaves",
    tags=["Leave Management"]
)


# API 1: Apply for Leave
@router.post("/", response_model=LeaveResponse)
def apply_leave(
    leave_data: LeaveCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    ensure_self_or_hr(current_user, leave_data.employee_id)
    employee = db.query(Employee).filter(
        Employee.id == leave_data.employee_id
    ).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    new_leave = Leave(
        **leave_data.model_dump(),
        status="Pending",
        applied_date=date.today()
    )

    db.add(new_leave)
    db.commit()
    db.refresh(new_leave)

    return new_leave


# API 2: Get All Leave Applications
@router.get("/", response_model=list[LeaveResponse])
def get_all_leaves(
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    return db.query(Leave).order_by(
        Leave.applied_date.desc()
    ).all()


# API 3: Get Employee Leave History
@router.get(
    "/employee/{employee_id}/history",
    response_model=list[LeaveResponse]
)
def get_employee_leave_history(
    employee_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    ensure_self_or_hr(current_user, employee_id)
    employee = db.query(Employee).filter(
        Employee.id == employee_id
    ).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    return db.query(Leave).filter(
        Leave.employee_id == employee_id
    ).order_by(Leave.applied_date.desc()).all()


# API 4: Get Leave by ID
@router.get("/{leave_id}", response_model=LeaveResponse)
def get_leave(
    leave_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    leave = db.query(Leave).filter(Leave.id == leave_id).first()

    if leave is None:
        raise HTTPException(status_code=404, detail="Leave application not found")

    ensure_self_or_hr(current_user, leave.employee_id)
    return leave


# API 5: Update Leave Application
@router.put("/{leave_id}", response_model=LeaveResponse)
def update_leave(
    leave_id: int,
    leave_data: LeaveCreate,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    leave = db.query(Leave).filter(Leave.id == leave_id).first()

    if leave is None:
        raise HTTPException(status_code=404, detail="Leave application not found")

    ensure_self_or_hr(current_user, leave.employee_id)
    ensure_self_or_hr(current_user, leave_data.employee_id)

    if leave.status != "Pending":
        raise HTTPException(status_code=400, detail="Only pending leave applications can be updated")

    for key, value in leave_data.model_dump().items():
        setattr(leave, key, value)

    db.commit()
    db.refresh(leave)

    return leave


# API 6: Approve Leave
@router.put("/{leave_id}/approve")
def approve_leave(
    leave_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    leave = db.query(Leave).filter(Leave.id == leave_id).first()

    if leave is None:
        raise HTTPException(status_code=404, detail="Leave application not found")

    if leave.status != "Pending":
        raise HTTPException(status_code=400, detail="Only pending leave applications can be approved")

    leave.status = "Approved"
    db.commit()
    db.refresh(leave)

    return {
        "message": "Leave approved successfully",
        "leave_id": leave.id,
        "status": leave.status
    }


# API 7: Reject Leave
@router.put("/{leave_id}/reject")
def reject_leave(
    leave_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db)
):
    leave = db.query(Leave).filter(Leave.id == leave_id).first()

    if leave is None:
        raise HTTPException(status_code=404, detail="Leave application not found")

    if leave.status != "Pending":
        raise HTTPException(status_code=400, detail="Only pending leave applications can be rejected")

    leave.status = "Rejected"
    db.commit()
    db.refresh(leave)

    return {
        "message": "Leave rejected successfully",
        "leave_id": leave.id,
        "status": leave.status
    }


# API 8: Delete Leave Application
@router.delete("/{leave_id}")
def delete_leave(
    leave_id: int,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    leave = db.query(Leave).filter(Leave.id == leave_id).first()

    if leave is None:
        raise HTTPException(status_code=404, detail="Leave application not found")

    ensure_self_or_hr(current_user, leave.employee_id)

    db.delete(leave)
    db.commit()

    return {
        "message": "Leave application deleted successfully"
    }
