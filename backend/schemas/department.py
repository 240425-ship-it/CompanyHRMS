
from pydantic import BaseModel, ConfigDict


class DepartmentCreate(BaseModel):
    department_id: str
    department_name: str
    description: str


class DepartmentResponse(DepartmentCreate):
    id: int
    employee_count: int = 0

    model_config = ConfigDict(from_attributes=True)
