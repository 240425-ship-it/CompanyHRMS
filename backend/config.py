import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")


def _normalize_database_url(raw_url: str | None) -> str:
    """Normalize PostgreSQL connection strings to use the psycopg v3 SQLAlchemy driver."""
    if not raw_url:
        raise RuntimeError(
            "DATABASE_URL is not set. Add your PostgreSQL/Neon connection string to backend/.env."
        )

    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]

    return url


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes"}


ENVIRONMENT = os.getenv("ENVIRONMENT", "development").strip().lower()
FORCE_HTTPS = _parse_bool(os.getenv("FORCE_HTTPS"), default=(ENVIRONMENT == "production"))
ENABLE_DOCS = _parse_bool(os.getenv("ENABLE_DOCS"), default=(ENVIRONMENT != "production"))

DATABASE_URL = _normalize_database_url(os.getenv("DATABASE_URL"))

_DEV_FALLBACK_SECRET = "development-secret-change-this-before-deployment"
SECRET_KEY = os.getenv("SECRET_KEY", _DEV_FALLBACK_SECRET)

if ENVIRONMENT == "production" and (
    not SECRET_KEY or SECRET_KEY == _DEV_FALLBACK_SECRET or len(SECRET_KEY) < 32
):
    raise RuntimeError(
        "A strong SECRET_KEY (>= 32 characters) must be configured in backend/.env for production."
    )

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))

_raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in _raw_origins.split(",")
    if origin.strip()
]
