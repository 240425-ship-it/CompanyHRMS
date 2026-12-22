
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.database.connection import engine, Base

from backend.models.employee import Employee
from backend.models.department import Department
from backend.models.payroll import Payroll
from backend.models.leave import Leave
from backend.models.attendance import Attendance
from backend.models.recruitment import Recruitment
from backend.models.performance import Performance
from backend.models.training import Training
from backend.models.user import User

from backend.routers.employee import router as employee_router
from backend.routers.department import router as department_router
from backend.routers.payroll import router as payroll_router
from backend.routers.leave import router as leave_router
from backend.routers.attendance import router as attendance_router
from backend.routers.recruitment import router as recruitment_router
from backend.routers.performance import router as performance_router
from backend.routers.training import router as training_router
from backend.routers.user import router as user_router
from backend.routers.reports import router as reports_router


app = FastAPI(
    title="Company HRMS",
    description="Human Resource Management System",
    version="1.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


Base.metadata.create_all(bind=engine)


@app.get("/")
def home():
    return {
        "message": "Welcome to Company HRMS!",
        "status": "Backend is running successfully"
    }


app.include_router(employee_router)
app.include_router(department_router)
app.include_router(payroll_router)
app.include_router(leave_router)
app.include_router(attendance_router)
app.include_router(recruitment_router)
app.include_router(performance_router)
app.include_router(training_router)
app.include_router(user_router)
app.include_router(reports_router)
