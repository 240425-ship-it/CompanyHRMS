from sqlalchemy import Column, Integer, String, Date
from backend.database.connection import Base


class Recruitment(Base):
    __tablename__ = "recruitments"

    id = Column(Integer, primary_key=True, index=True)

    job_title = Column(String, nullable=False)
    department = Column(String, nullable=False)
    job_description = Column(String, nullable=False)

    vacancies = Column(Integer, nullable=False)

    employment_type = Column(String, default="Full-Time")

    location = Column(String)

    application_deadline = Column(Date)

    status = Column(String, default="Open")