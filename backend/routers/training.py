from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.training import Training
from backend.models.employee import Employee
from backend.routers.user import require_roles
from backend.schemas.training import TrainingCreate, TrainingResponse


router = APIRouter(
    prefix="/trainings",
    tags=["Training Management"],
    dependencies=[Depends(require_roles("Admin", "HR"))],
)


# API 1: Create Training
@router.post("/", response_model=TrainingResponse)
def create_training(
    data: TrainingCreate,
    db: Session = Depends(get_db)
):
    if data.employee_id is not None:
        employee = db.query(Employee).filter(
            Employee.id == data.employee_id
        ).first()

        if employee is None:
            raise HTTPException(
                status_code=404,
                detail="Employee not found"
            )

    new_training = Training(**data.model_dump())

    db.add(new_training)
    db.commit()
    db.refresh(new_training)

    return new_training


# API 2: Get All Trainings
@router.get("/", response_model=list[TrainingResponse])
def get_all_trainings(db: Session = Depends(get_db)):
    return db.query(Training).all()


# API 3: Get Training by ID
@router.get("/{training_id}", response_model=TrainingResponse)
def get_training(
    training_id: int,
    db: Session = Depends(get_db)
):
    training = db.query(Training).filter(
        Training.id == training_id
    ).first()

    if training is None:
        raise HTTPException(
            status_code=404,
            detail="Training not found"
        )

    return training


# API 4: Update Training
@router.put("/{training_id}", response_model=TrainingResponse)
def update_training(
    training_id: int,
    data: TrainingCreate,
    db: Session = Depends(get_db)
):
    training = db.query(Training).filter(
        Training.id == training_id
    ).first()

    if training is None:
        raise HTTPException(
            status_code=404,
            detail="Training not found"
        )

    if data.employee_id is not None:
        employee = db.query(Employee).filter(
            Employee.id == data.employee_id
        ).first()

        if employee is None:
            raise HTTPException(
                status_code=404,
                detail="Employee not found"
            )

    for key, value in data.model_dump().items():
        setattr(training, key, value)

    db.commit()
    db.refresh(training)

    return training


# API 5: Delete Training
@router.delete("/{training_id}")
def delete_training(
    training_id: int,
    db: Session = Depends(get_db)
):
    training = db.query(Training).filter(
        Training.id == training_id
    ).first()

    if training is None:
        raise HTTPException(
            status_code=404,
            detail="Training not found"
        )

    db.delete(training)
    db.commit()

    return {
        "message": "Training deleted successfully"
    }