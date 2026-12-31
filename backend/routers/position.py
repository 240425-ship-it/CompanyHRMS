from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.employee import Employee
from backend.models.organization import Position
from backend.routers.user import get_current_user, require_roles
from backend.schemas.employee import EmployeeResponse
from backend.schemas.organization import PositionCreate, PositionResponse


router = APIRouter(
    prefix="/positions",
    tags=["Positions"],
)


@router.post("/", response_model=PositionResponse)
def create_position(
    position: PositionCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    code = position.position_id.strip().upper()
    name = position.position_name.strip()
    if db.query(Position).filter((Position.position_id == code) | (Position.position_name == name)).first():
        raise HTTPException(status_code=409, detail="Position code or name already exists.")

    new_pos = Position(
        position_id=code,
        position_name=name,
        description=position.description.strip() if position.description else None,
    )
    db.add(new_pos)
    db.commit()
    db.refresh(new_pos)
    new_pos.employee_count = 0
    return new_pos


@router.get("/", response_model=list[PositionResponse])
def get_positions(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    positions = db.query(Position).order_by(Position.position_name.asc()).all()
    for pos in positions:
        pos.employee_count = db.query(Employee).filter(Employee.position_id == pos.id).count()
    return positions


@router.get("/{position_id}/employees", response_model=list[EmployeeResponse])
def get_position_employees(
    position_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    pos = db.query(Position).filter(Position.id == position_id).first()
    if pos is None:
        raise HTTPException(status_code=404, detail="Position not found")
    return db.query(Employee).filter(Employee.position_id == position_id).all()


@router.put("/{position_id}", response_model=PositionResponse)
def update_position(
    position_id: int,
    position_data: PositionCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    pos = db.query(Position).filter(Position.id == position_id).first()
    if pos is None:
        raise HTTPException(status_code=404, detail="Position not found")

    code = position_data.position_id.strip().upper()
    name = position_data.position_name.strip()
    dup = (
        db.query(Position)
        .filter(
            Position.id != position_id,
            (Position.position_id == code) | (Position.position_name == name),
        )
        .first()
    )
    if dup:
        raise HTTPException(status_code=409, detail="Another position already uses this code or name.")

    pos.position_id = code
    pos.position_name = name
    pos.description = position_data.description.strip() if position_data.description else None
    db.query(Employee).filter(Employee.position_id == position_id).update({Employee.designation: name})
    db.commit()
    db.refresh(pos)
    pos.employee_count = db.query(Employee).filter(Employee.position_id == position_id).count()
    return pos


@router.delete("/{position_id}")
def delete_position(
    position_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    pos = db.query(Position).filter(Position.id == position_id).first()
    if pos is None:
        raise HTTPException(status_code=404, detail="Position not found")

    db.query(Employee).filter(Employee.position_id == position_id).update({Employee.position_id: None})
    db.delete(pos)
    db.commit()
    return {"message": "Position deleted successfully"}

