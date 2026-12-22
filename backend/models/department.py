
from sqlalchemy import Column, Integer, String
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)

    department_id = Column(String, unique=True, nullable=False)
    department_name = Column(String, unique=True, nullable=False)
    description = Column(String)

    # Relationship with Employee
    employees = relationship(
        "Employee",
        back_populates="department"
    )
