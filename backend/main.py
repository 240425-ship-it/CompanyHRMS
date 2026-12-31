import logging
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from backend.config import ALLOWED_ORIGINS, ENABLE_DOCS, FORCE_HTTPS
from backend.database.connection import Base, engine, ensure_schema_columns

from backend.models.employee import Employee
from backend.models.department import Department
from backend.models.organization import Position, Branch
from backend.models.payroll import Payroll
from backend.models.leave import Leave
from backend.models.attendance import Attendance
from backend.models.recruitment import Recruitment
from backend.models.performance import Performance
from backend.models.training import Training
from backend.models.user import User
from backend.models.document import EmployeeDocument
from backend.models.shift import Timetable, Shift
from backend.models.rule import AttendanceRule, Holiday
from backend.models.device import BiometricDevice, BiometricPunchLog

from backend.routers.employee import router as employee_router
from backend.routers.department import router as department_router
from backend.routers.position import router as position_router
from backend.routers.branch import router as branch_router
from backend.routers.payroll import router as payroll_router
from backend.routers.leave import router as leave_router
from backend.routers.attendance import router as attendance_router
from backend.routers.recruitment import router as recruitment_router
from backend.routers.performance import router as performance_router
from backend.routers.training import router as training_router
from backend.routers.user import router as user_router
from backend.routers.reports import router as reports_router
from backend.routers.dashboard import router as dashboard_router
from backend.routers.document import router as document_router
from backend.routers.device import router as device_router

logger = logging.getLogger("companyhrms")

app = FastAPI(
    title="Company HRMS",
    description="Human Resource Management System",
    version="1.0.0",
    docs_url="/docs" if ENABLE_DOCS else None,
    redoc_url="/redoc" if ENABLE_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_DOCS else None,
)


@app.middleware("http")
async def enforce_https_and_security_headers(request: Request, call_next):
    """Redirect insecure HTTP requests in production and attach security headers."""
    if FORCE_HTTPS:
        proto = request.headers.get("x-forwarded-proto", request.url.scheme)
        host = request.url.hostname or ""
        if proto == "http" and host not in {"localhost", "127.0.0.1"}:
            https_url = str(request.url.replace(scheme="https"))
            return RedirectResponse(url=https_url, status_code=307)

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if FORCE_HTTPS:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Return a clean JSON error without exposing internal tracebacks in production."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path, exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


Base.metadata.create_all(bind=engine)
ensure_schema_columns()


@app.get("/")
def home():
    return {
        "message": "Welcome to Company HRMS!",
        "status": "Backend is running successfully",
    }


@app.get("/health")
def health_check():
    """Verify application and PostgreSQL database connectivity."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        logger.error("Database health check failed: %s", exc)
        return JSONResponse(
            status_code=503,
            content={"status": "error", "database": "unreachable"},
        )
    return {"status": "ok", "database": "connected"}


app.include_router(employee_router)
app.include_router(department_router)
app.include_router(position_router)
app.include_router(branch_router)
app.include_router(payroll_router)
app.include_router(leave_router)
app.include_router(attendance_router)
app.include_router(recruitment_router)
app.include_router(performance_router)
app.include_router(training_router)
app.include_router(user_router)
app.include_router(reports_router)
app.include_router(dashboard_router)
app.include_router(document_router)
app.include_router(device_router)
