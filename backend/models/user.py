from sqlalchemy import Column, Integer, String, Boolean, ForeignKey
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)

    username = Column(String, unique=True, nullable=False)

    email = Column(String, unique=True, nullable=False)

    hashed_password = Column(String, nullable=False)

    role = Column(String, default="Employee")

    is_active = Column(Boolean, default=True)

    employee_id = Column(
        Integer,
        ForeignKey("employees.id"),
        nullable=True,
        unique=True
    )

    employee = relationship("Employee")