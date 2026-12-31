from pydantic import BaseModel, ConfigDict


class PositionCreate(BaseModel):
    position_id: str
    position_name: str
    description: str | None = None


class PositionResponse(PositionCreate):
    id: int
    employee_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class BranchCreate(BaseModel):
    branch_code: str
    branch_name: str
    location: str | None = None
    description: str | None = None


class BranchResponse(BranchCreate):
    id: int
    employee_count: int = 0

    model_config = ConfigDict(from_attributes=True)

