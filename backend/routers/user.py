
from datetime import datetime, timedelta, timezone
import os

from jose import jwt, JWTError
from passlib.context import CryptContext

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Body
)
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.models.user import User
from backend.models.employee import Employee
from backend.schemas.user import (
    UserCreate,
    UserLogin,
    UserResponse,
    TokenResponse
)


router = APIRouter(
    prefix="/users",
    tags=["User & Role Management"]
)


pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)

security = HTTPBearer(auto_error=False)

SECRET_KEY = os.getenv(
    "SECRET_KEY",
    "development-secret-change-this-before-deployment"
)

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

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


# API 1: Register User
@router.post("/register", response_model=UserResponse)
def register_user(
    data: UserCreate,
    db: Session = Depends(get_db)
):
    if data.role != "Employee":
        raise HTTPException(
            status_code=403,
            detail="Public registration is only allowed for Employee accounts"
        )

    existing_user = db.query(User).filter(
        (User.username == data.username) |
        (User.email == data.email)
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Username or email already exists"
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

        linked_user = db.query(User).filter(
            User.employee_id == data.employee_id
        ).first()

        if linked_user:
            raise HTTPException(
                status_code=409,
                detail="This employee already has a user account"
            )

    hashed_password = pwd_context.hash(data.password)

    new_user = User(
        username=data.username,
        email=data.email,
        hashed_password=hashed_password,
        role="Employee",
        employee_id=data.employee_id
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return new_user


# API 2: User Login
@router.post("/login", response_model=TokenResponse)
def login_user(
    data: UserLogin,
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.username == data.username
    ).first()

    if user is None or not pwd_context.verify(
        data.password,
        user.hashed_password
    ):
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
            "role": user.role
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
            "department_name": employee.department_name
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
