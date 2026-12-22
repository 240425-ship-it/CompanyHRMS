
from sqlalchemy import Column, Integer, String, ForeignKey, Numeric, Date, UniqueConstraint
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class Payroll(Base):
    __tablename__ = "payrolls"

    id = Column(Integer, primary_key=True, index=True)

    employee_id = Column(
        Integer,
        ForeignKey("employees.id"),
        nullable=False
    )

    pay_month = Column(Integer, nullable=False)
    pay_year = Column(Integer, nullable=False)

    basic_salary = Column(Numeric(12, 2), nullable=False)
    allowances = Column(Numeric(12, 2), default=0)
    deductions = Column(Numeric(12, 2), default=0)
    net_salary = Column(Numeric(12, 2), nullable=False)

    payment_status = Column(String, default="Pending")
    payment_date = Column(Date, nullable=True)

    employee = relationship("Employee")

    __table_args__ = (
        UniqueConstraint(
            "employee_id",
            "pay_month",
            "pay_year",
            name="unique_employee_monthly_payroll"
        ),
    )
