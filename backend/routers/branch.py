from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.employee import Employee
from backend.models.organization import Branch
from backend.routers.user import get_current_user, require_roles
from backend.schemas.employee import EmployeeResponse
from backend.schemas.organization import BranchCreate, BranchResponse


router = APIRouter(
    prefix="/branches",
    tags=["Branches & Areas"],
)


@router.post("/", response_model=BranchResponse)
def create_branch(
    branch: BranchCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    code = branch.branch_code.strip().upper()
    name = branch.branch_name.strip()
    if db.query(Branch).filter((Branch.branch_code == code) | (Branch.branch_name == name)).first():
        raise HTTPException(status_code=409, detail="Branch code or name already exists.")

    new_branch = Branch(
        branch_code=code,
        branch_name=name,
        location=branch.location.strip() if branch.location else None,
        description=branch.description.strip() if branch.description else None,
    )
    db.add(new_branch)
    db.commit()
    db.refresh(new_branch)
    new_branch.employee_count = 0
    return new_branch


@router.get("/", response_model=list[BranchResponse])
def get_branches(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db),
):
    branches = db.query(Branch).order_by(Branch.branch_name.asc()).all()
    for br in branches:
        br.employee_count = db.query(Employee).filter(Employee.branch_id == br.id).count()
    return branches


@router.get("/{branch_id}/employees", response_model=list[EmployeeResponse])
def get_branch_employees(
    branch_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    br = db.query(Branch).filter(Branch.id == branch_id).first()
    if br is None:
        raise HTTPException(status_code=404, detail="Branch not found")
    return db.query(Employee).filter(Employee.branch_id == branch_id).all()


@router.put("/{branch_id}", response_model=BranchResponse)
def update_branch(
    branch_id: int,
    branch_data: BranchCreate,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    br = db.query(Branch).filter(Branch.id == branch_id).first()
    if br is None:
        raise HTTPException(status_code=404, detail="Branch not found")

    code = branch_data.branch_code.strip().upper()
    name = branch_data.branch_name.strip()
    dup = (
        db.query(Branch)
        .filter(
            Branch.id != branch_id,
            (Branch.branch_code == code) | (Branch.branch_name == name),
        )
        .first()
    )
    if dup:
        raise HTTPException(status_code=409, detail="Another branch already uses this code or name.")

    br.branch_code = code
    br.branch_name = name
    br.location = branch_data.location.strip() if branch_data.location else None
    br.description = branch_data.description.strip() if branch_data.description else None
    db.query(Employee).filter(Employee.branch_id == branch_id).update({Employee.branch_area: name})
    db.commit()
    db.refresh(br)
    br.employee_count = db.query(Employee).filter(Employee.branch_id == branch_id).count()
    return br


@router.delete("/{branch_id}")
def delete_branch(
    branch_id: int,
    current_user=Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    br = db.query(Branch).filter(Branch.id == branch_id).first()
    if br is None:
        raise HTTPException(status_code=404, detail="Branch not found")

    db.query(Employee).filter(Employee.branch_id == branch_id).update({Employee.branch_id: None})
    db.delete(br)
    db.commit()
    return {"message": "Branch deleted successfully"}

