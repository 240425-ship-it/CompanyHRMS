from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.performance import Performance
from backend.models.employee import Employee
from backend.schemas.performance import (
    PerformanceCreate,
    PerformanceResponse
)


router = APIRouter(
    prefix="/performances",
    tags=["Performance Management"]
)


# API 1: Create Performance Review
@router.post("/", response_model=PerformanceResponse)
def create_performance(
    data: PerformanceCreate,
    db: Session = Depends(get_db)
):
    employee = db.query(Employee).filter(
        Employee.id == data.employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee not found"
        )

    new_review = Performance(**data.model_dump())

    db.add(new_review)
    db.commit()
    db.refresh(new_review)

    return new_review


# API 2: Get All Performance Reviews
@router.get("/", response_model=list[PerformanceResponse])
def get_all_performances(db: Session = Depends(get_db)):
    return db.query(Performance).all()


# API 3: Get Performance Review by ID
@router.get("/{performance_id}", response_model=PerformanceResponse)
def get_performance(
    performance_id: int,
    db: Session = Depends(get_db)
):
    review = db.query(Performance).filter(
        Performance.id == performance_id
    ).first()

    if review is None:
        raise HTTPException(
            status_code=404,
            detail="Performance review not found"
        )

    return review