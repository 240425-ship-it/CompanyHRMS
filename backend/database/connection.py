import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from backend.config import DATABASE_URL


def _configure_windows_libpq() -> None:
    """Register signed PostgreSQL bin directories on Windows for psycopg pure-python mode."""
    if os.name != "nt":
        return

    program_files = Path(os.environ.get("ProgramFiles", r"C:\Program Files"))
    pg_root = program_files / "PostgreSQL"
    if not pg_root.is_dir():
        return

    try:
        candidates = sorted(pg_root.iterdir(), reverse=True)
    except OSError:
        return

    for version_dir in candidates:
        bin_dir = version_dir / "bin"
        if (bin_dir / "libpq.dll").is_file():
            bin_str = str(bin_dir)
            if bin_str not in os.environ.get("PATH", ""):
                os.environ["PATH"] = f"{bin_str};{os.environ.get('PATH', '')}"
            if hasattr(os, "add_dll_directory"):
                try:
                    os.add_dll_directory(bin_str)
                except OSError:
                    pass
            break


_configure_windows_libpq()

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=300,
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
