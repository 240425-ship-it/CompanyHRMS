from sqlalchemy import Column, Integer, String
from sqlalchemy.orm import relationship

from backend.database.connection import Base


class Position(Base):
    __tablename__ = "positions"

    id = Column(Integer, primary_key=True, index=True)

    position_id = Column(String, unique=True, nullable=False)
    position_name = Column(String, unique=True, nullable=False)
    description = Column(String, nullable=True)

    employees = relationship("Employee", back_populates="position")


class Branch(Base):
    __tablename__ = "branches"

    id = Column(Integer, primary_key=True, index=True)

    branch_code = Column(String, unique=True, nullable=False)
    branch_name = Column(String, unique=True, nullable=False)
    location = Column(String, nullable=True)
    description = Column(String, nullable=True)

    employees = relationship("Employee", back_populates="branch")

