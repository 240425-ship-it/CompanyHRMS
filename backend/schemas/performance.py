from pydantic import BaseModel, ConfigDict, Field
from datetime import date


class PerformanceCreate(BaseModel):
    employee_id: int
    review_date: date
    reviewer_name: str

    rating: int = Field(ge=1, le=5)

    strengths: str | None = None
    areas_for_improvement: str | None = None
    feedback: str | None = None


class PerformanceResponse(PerformanceCreate):
    id: int

    model_config = ConfigDict(from_attributes=True)