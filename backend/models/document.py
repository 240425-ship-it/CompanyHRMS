from sqlalchemy import Column, Date, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class EmployeeDocument(Base):
    __tablename__ = "employee_documents"

    id = Column(Integer, primary_key=True, index=True)

    employee_id = Column(
        Integer,
        ForeignKey("employees.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    document_type = Column(String, nullable=False)
    document_number = Column(String, nullable=True)

    issue_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=False, index=True)

    notes = Column(String, nullable=True)

    employee = relationship("Employee", back_populates="documents")

