
from sqlalchemy import Column, Integer, String, ForeignKey
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True, index=True)

    employee_id = Column(String, unique=True, nullable=False)
    name = Column(String, nullable=False)
    phone_no = Column(String)
    email_address = Column(String, unique=True)

    national_id = Column(String, unique=True)
    national_address = Column(String)

    passport_number = Column(String, unique=True)

    local_address = Column(String)
    home_address = Column(String)

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True
    )

    # Relationship with Department
    department = relationship(
        "Department",
        back_populates="employees"
    )

    documents = relationship(
        "EmployeeDocument",
        back_populates="employee",
        cascade="all, delete-orphan",
    )

    # Get Department Name
    @property
    def department_name(self):
        if self.department:
            return self.department.department_name
        return None
