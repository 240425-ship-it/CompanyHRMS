from pydantic import BaseModel, ConfigDict, field_validator
from datetime import date


class TrainingCreate(BaseModel):
    training_title: str
    description: str | None = None
    trainer_name: str
    start_date: date
    end_date: date
    location: str | None = None
    status: str = "Scheduled"
    employee_id: int | None = None

    @field_validator("end_date")
    @classmethod
    def validate_end_date(cls, value, info):
        start_date = info.data.get("start_date")

        if start_date and value < start_date:
            raise ValueError("End date cannot be before start date")

        return value


class TrainingResponse(TrainingCreate):
    id: int

    model_config = ConfigDict(from_attributes=True)