
from datetime import datetime, timedelta, timezone

from jose import jwt, JWTError
from passlib.context import CryptContext

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Body,
    Request,
)
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from backend.config import ACCESS_TOKEN_EXPIRE_MINUTES, ALGORITHM, SECRET_KEY
from backend.database.connection import get_db
from backend.models.user import User
from backend.models.employee import Employee
from backend.schemas.user import (
    UserCreate,
    UserLogin,
    UserResponse,
    TokenResponse,
)
from backend.security import check_rate_limit, reject_honeypot


router = APIRouter(
    prefix="/users",
    tags=["User & Role Management"],
)


pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto",
)

security = HTTPBearer(auto_error=False)

ALLOWED_ROLES = ["Admin", "HR", "Employee"]


# Create JWT access token
def create_access_token(data: dict):
    to_encode = data.copy()

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    to_encode.update({"exp": expire})

    return jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


# Verify token and identify logged-in user
def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db)
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required"
        )

    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = payload.get("sub")

        if user_id is None:
            raise HTTPException(
                status_code=401,
                detail="Invalid token"
            )

    except JWTError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    try:
        user_id = int(user_id)
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Invalid token"
        )

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if user is None or not user.is_active:
        raise HTTPException(
            status_code=401,
            detail="User not found or inactive"
        )

    return user


# Check user role
def require_roles(*allowed_roles):
    def role_checker(
        current_user: User = Depends(get_current_user)
    ):
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to access this resource"
            )

        return current_user

    return role_checker


def ensure_self_or_hr(current_user: User, employee_id: int) -> None:
    """Allow Admin/HR access to any employee or Employees access to their own record."""
    if current_user.role in ["Admin", "HR"]:
        return
    if current_user.employee_id is None or current_user.employee_id != employee_id:
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to access another employee's record",
        )


# API 1: Create User (Admin and HR only)
@router.post("/", response_model=UserResponse)
def create_user(
    data: UserCreate,
    current_user: User = Depends(require_roles("Admin", "HR")),
    db: Session = Depends(get_db),
):
    if data.role not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=400,
            detail="Invalid role. Choose Admin, HR or Employee.",
        )

    if data.role == "Admin" and current_user.role != "Admin":
        raise HTTPException(
            status_code=403,
            detail="Only an Admin can create another Admin account.",
        )

    username = data.username.strip()
    email = data.email.strip().lower()

    existing_user = db.query(User).filter(
        (User.username == username) | (User.email == email)
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=409,
            detail="Username or email already exists",
        )

    if data.employee_id is not None:
        employee = db.query(Employee).filter(
            Employee.id == data.employee_id
        ).first()

        if employee is None:
            raise HTTPException(
                status_code=404,
                detail="Employee not found",
            )

        linked_user = db.query(User).filter(
            User.employee_id == data.employee_id
        ).first()

        if linked_user:
            raise HTTPException(
                status_code=409,
                detail="This employee already has a user account",
            )

    if len(data.password.encode("utf-8")) > 72:
        raise HTTPException(
            status_code=400,
            detail="Password cannot exceed 72 bytes.",
        )

    hashed_password = pwd_context.hash(data.password)

    new_user = User(
        username=username,
        email=email,
        hashed_password=hashed_password,
        role=data.role,
        employee_id=data.employee_id,
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return new_user


# API 2: User Login
@router.post("/login", response_model=TokenResponse)
def login_user(
    request: Request,
    data: UserLogin,
    db: Session = Depends(get_db)
):
    check_rate_limit(request, bucket="login", max_attempts=20, window_seconds=60)
    reject_honeypot(data.website)
    user = db.query(User).filter(
        User.username == data.username.strip()
    ).first()

    try:
        password_valid = user is not None and pwd_context.verify(
            data.password,
            user.hashed_password,
        )
    except ValueError:
        password_valid = False

    if not password_valid:
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="User account is inactive"
        )

    access_token = create_access_token(
        data={
            "sub": str(user.id),
            "role": user.role,
            "username": user.username,
            "employee_id": user.employee_id,
        }
    )

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }


# API 3: Get logged-in user's employee profile
@router.get("/me/profile")
def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if current_user.employee_id is None:
        raise HTTPException(
            status_code=404,
            detail="No employee profile is linked to this account"
        )

    employee = db.query(Employee).filter(
        Employee.id == current_user.employee_id
    ).first()

    if employee is None:
        raise HTTPException(
            status_code=404,
            detail="Employee profile not found"
        )

    return {
        "user_id": current_user.id,
        "username": current_user.username,
        "role": current_user.role,
        "employee": {
            "id": employee.id,
            "employee_id": employee.employee_id,
            "name": employee.name,
            "phone_no": employee.phone_no,
            "email_address": employee.email_address,
            "department_id": employee.department_id,
            "department_name": employee.department_name,
            "position_name": employee.position_name,
            "branch_area": employee.branch_name,
            "employee_type": employee.employee_type,
            "joining_date": employee.joining_date,
            "gender": employee.gender,
            "nationality": employee.nationality,
            "date_of_birth": employee.date_of_birth,
            "emergency_contact_name": employee.emergency_contact_name,
            "emergency_contact_relation": employee.emergency_contact_relation,
            "emergency_contact_phone": employee.emergency_contact_phone,
            "id_expiry_date": employee.id_expiry_date,
            "reporting_manager_name": employee.reporting_manager_name,
            "shift_name": employee.shift_name,
            "biometric_user_id": employee.biometric_user_id,
            "basic_salary": float(employee.basic_salary or 0),
            "allowances": float(employee.allowances or 0),
            "default_deductions": float(employee.default_deductions or 0),
            "local_address": employee.local_address,
            "home_address": employee.home_address,
        }
    }


# API 4: Get All Users (Admin and HR only)
@router.get("/", response_model=list[UserResponse])
def get_all_users(
    current_user: User = Depends(
        require_roles("Admin", "HR")
    ),
    db: Session = Depends(get_db)
):
    return db.query(User).all()


# API 5: Get User by ID
@router.get("/{user_id}", response_model=UserResponse)
def get_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if (
        current_user.role not in ["Admin", "HR"]
        and current_user.id != user_id
    ):
        raise HTTPException(
            status_code=403,
            detail="You can only view your own account"
        )

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    return user


# API 6: Update User Role (Admin and HR only)
@router.patch("/{user_id}/role", response_model=UserResponse)
def update_user_role(
    user_id: int,
    role: str = Body(..., embed=True),
    current_user: User = Depends(
        require_roles("Admin", "HR")
    ),
    db: Session = Depends(get_db)
):
    if role not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=400,
            detail="Invalid role. Choose Admin, HR or Employee."
        )

    if current_user.id == user_id:
        raise HTTPException(
            status_code=400,
            detail="You cannot change your own role."
        )

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    if (role == "Admin" or user.role == "Admin") and current_user.role != "Admin":
        raise HTTPException(
            status_code=403,
            detail="Only an Admin can assign or modify Admin roles."
        )

    if user.role == "Admin" and role != "Admin" and user.is_active:
        active_admins = db.query(User).filter(
            User.role == "Admin",
            User.is_active == True
        ).count()

        if active_admins <= 1:
            raise HTTPException(
                status_code=400,
                detail="Cannot remove the last active Admin."
            )

    user.role = role

    db.commit()
    db.refresh(user)

    return user


# API 7: Activate / Deactivate User (Admin and HR only)
@router.patch("/{user_id}/status", response_model=UserResponse)
def update_user_status(
    user_id: int,
    is_active: bool = Body(..., embed=True),
    current_user: User = Depends(
        require_roles("Admin", "HR")
    ),
    db: Session = Depends(get_db)
):
    if current_user.id == user_id and not is_active:
        raise HTTPException(
            status_code=400,
            detail="You cannot deactivate your own account."
        )

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    if user.role == "Admin" and current_user.role != "Admin":
        raise HTTPException(
            status_code=403,
            detail="Only an Admin can change an Admin account status."
        )

    if user.role == "Admin" and user.is_active and not is_active:
        active_admins = db.query(User).filter(
            User.role == "Admin",
            User.is_active == True
        ).count()

        if active_admins <= 1:
            raise HTTPException(
                status_code=400,
                detail="Cannot deactivate the last active Admin."
            )

    user.is_active = is_active

    db.commit()
    db.refresh(user)

    return user
