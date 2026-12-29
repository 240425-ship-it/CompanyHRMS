from sqlalchemy import Column, Date, ForeignKey, Integer, Numeric, String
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
    id_expiry_date = Column(Date, nullable=True)
    national_address = Column(String)

    passport_number = Column(String, unique=True)

    local_address = Column(String)
    home_address = Column(String)

    branch_area = Column(String, nullable=True)
    biometric_user_id = Column(String, nullable=True, index=True)

    basic_salary = Column(Numeric(12, 2), nullable=True, default=0)
    allowances = Column(Numeric(12, 2), nullable=True, default=0)
    default_deductions = Column(Numeric(12, 2), nullable=True, default=0)

    department_id = Column(
        Integer,
        ForeignKey("departments.id"),
        nullable=True
    )

    reporting_manager_id = Column(
        Integer,
        ForeignKey("employees.id", ondelete="SET NULL"),
        nullable=True,
    )

    shift_id = Column(
        Integer,
        ForeignKey("shifts.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Relationships
    department = relationship(
        "Department",
        back_populates="employees"
    )

    reporting_manager = relationship(
        "Employee",
        remote_side=[id],
        post_update=True,
    )

    shift = relationship(
        "Shift",
        back_populates="employees",
    )

    documents = relationship(
        "EmployeeDocument",
        back_populates="employee",
        cascade="all, delete-orphan",
    )

    @property
    def department_name(self):
        if self.department:
            return self.department.department_name
        return None

    @property
    def reporting_manager_name(self):
        if self.reporting_manager:
            return self.reporting_manager.name
        return None

    @property
    def reporting_manager_code(self):
        if self.reporting_manager:
            return self.reporting_manager.employee_id
        return None

    @property
    def shift_name(self):
        if self.shift:
            return self.shift.shift_name
        return None
