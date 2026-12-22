from sqlalchemy import Column, Integer, String, Date, ForeignKey, Text
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class Performance(Base):
    __tablename__ = "performances"

    id = Column(Integer, primary_key=True, index=True)

    employee_id = Column(
        Integer,
        ForeignKey("employees.id"),
        nullable=False
    )

    review_date = Column(Date, nullable=False)

    reviewer_name = Column(String, nullable=False)

    rating = Column(Integer, nullable=False)

    strengths = Column(Text, nullable=True)

    areas_for_improvement = Column(Text, nullable=True)

    feedback = Column(Text, nullable=True)

    employee = relationship("Employee")