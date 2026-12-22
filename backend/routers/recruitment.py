from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.recruitment import Recruitment
from backend.routers.user import require_roles
from backend.schemas.recruitment import (
    RecruitmentCreate,
    RecruitmentResponse
)

router = APIRouter(
    prefix="/recruitments",
    tags=["Recruitment Management"],
    dependencies=[Depends(require_roles("Admin", "HR"))],
)


# API 1: Create Recruitment
@router.post("/", response_model=RecruitmentResponse)
def create_recruitment(
    data: RecruitmentCreate,
    db: Session = Depends(get_db)
):
    if data.vacancies <= 0:
        raise HTTPException(
            status_code=400,
            detail="Vacancies must be greater than zero"
        )

    new_job = Recruitment(**data.model_dump())

    db.add(new_job)
    db.commit()
    db.refresh(new_job)

    return new_job


# API 2: Get All Recruitments
@router.get("/", response_model=list[RecruitmentResponse])
def get_recruitments(db: Session = Depends(get_db)):
    return db.query(Recruitment).all()


# API 3: Get Recruitment by ID
@router.get("/{recruitment_id}", response_model=RecruitmentResponse)
def get_recruitment(
    recruitment_id: int,
    db: Session = Depends(get_db)
):
    job = db.query(Recruitment).filter(
        Recruitment.id == recruitment_id
    ).first()

    if job is None:
        raise HTTPException(
            status_code=404,
            detail="Recruitment not found"
        )

    return job


# API 4: Update Recruitment
@router.put("/{recruitment_id}", response_model=RecruitmentResponse)
def update_recruitment(
    recruitment_id: int,
    data: RecruitmentCreate,
    db: Session = Depends(get_db)
):
    job = db.query(Recruitment).filter(
        Recruitment.id == recruitment_id
    ).first()

    if job is None:
        raise HTTPException(
            status_code=404,
            detail="Recruitment not found"
        )

    if data.vacancies <= 0:
        raise HTTPException(
            status_code=400,
            detail="Vacancies must be greater than zero"
        )

    for key, value in data.model_dump().items():
        setattr(job, key, value)

    db.commit()
    db.refresh(job)

    return job


# API 5: Delete Recruitment
@router.delete("/{recruitment_id}")
def delete_recruitment(
    recruitment_id: int,
    db: Session = Depends(get_db)
):
    job = db.query(Recruitment).filter(
        Recruitment.id == recruitment_id
    ).first()

    if job is None:
        raise HTTPException(
            status_code=404,
            detail="Recruitment not found"
        )

    db.delete(job)
    db.commit()

    return {
        "message": "Recruitment deleted successfully"
    }