from pydantic import BaseModel, ConfigDict
from datetime import date


class RecruitmentCreate(BaseModel):
    job_title: str
    department: str
    job_description: str
    vacancies: int
    employment_type: str = "Full-Time"
    location: str | None = None
    application_deadline: date | None = None
    status: str = "Open"


class RecruitmentResponse(RecruitmentCreate):
    id: int

    model_config = ConfigDict(from_attributes=True)