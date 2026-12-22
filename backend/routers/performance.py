from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.performance import Performance
from backend.models.employee import Employee
from backend.routers.user import require_roles
from backend.schemas.performance import (
    PerformanceCreate,
    PerformanceResponse,
)


router = APIRouter(
    prefix="/performances",
    tags=["Performance Management"],
    dependencies=[Depends(require_roles("Admin", "HR"))],
)


# API 1: Create Performance Review
@router.post("/", response_model=PerformanceResponse)
def create_performance(
    data: PerformanceCreate,
    db: Session = Depends(get_db),
):
    employee = db.query(Employee).filter(Employee.id == data.employee_id).first()

    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    new_review = Performance(**data.model_dump())

    db.add(new_review)
    db.commit()
    db.refresh(new_review)

    return new_review


# API 2: Get All Performance Reviews
@router.get("/", response_model=list[PerformanceResponse])
def get_all_performances(db: Session = Depends(get_db)):
    return db.query(Performance).order_by(Performance.review_date.desc()).all()


# API 3: Get Performance Review by ID
@router.get("/{performance_id}", response_model=PerformanceResponse)
def get_performance(
    performance_id: int,
    db: Session = Depends(get_db),
):
    review = db.query(Performance).filter(Performance.id == performance_id).first()

    if review is None:
        raise HTTPException(status_code=404, detail="Performance review not found")

    return review


# API 4: Update Performance Review
@router.put("/{performance_id}", response_model=PerformanceResponse)
def update_performance(
    performance_id: int,
    data: PerformanceCreate,
    db: Session = Depends(get_db),
):
    review = db.query(Performance).filter(Performance.id == performance_id).first()

    if review is None:
        raise HTTPException(status_code=404, detail="Performance review not found")

    employee = db.query(Employee).filter(Employee.id == data.employee_id).first()
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")

    for key, value in data.model_dump().items():
        setattr(review, key, value)

    db.commit()
    db.refresh(review)

    return review


# API 5: Delete Performance Review
@router.delete("/{performance_id}")
def delete_performance(
    performance_id: int,
    db: Session = Depends(get_db),
):
    review = db.query(Performance).filter(Performance.id == performance_id).first()

    if review is None:
        raise HTTPException(status_code=404, detail="Performance review not found")

    db.delete(review)
    db.commit()

    return {"message": "Performance review deleted successfully"}
