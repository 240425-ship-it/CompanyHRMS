import os
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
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


def ensure_schema_columns() -> None:
    """Safely add newly introduced nullable columns on existing production tables."""
    dialect = engine.dialect.name
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())

    alter_specs = {
        "employees": [
            ("id_expiry_date", "DATE"),
            ("branch_area", "VARCHAR"),
            ("designation", "VARCHAR"),
            ("employee_type", "VARCHAR DEFAULT 'Full-Time'"),
            ("joining_date", "DATE"),
            ("gender", "VARCHAR"),
            ("nationality", "VARCHAR"),
            ("date_of_birth", "DATE"),
            ("emergency_contact_name", "VARCHAR"),
            ("emergency_contact_relation", "VARCHAR"),
            ("emergency_contact_phone", "VARCHAR"),
            ("biometric_user_id", "VARCHAR"),
            ("basic_salary", "NUMERIC(12, 2) DEFAULT 0"),
            ("allowances", "NUMERIC(12, 2) DEFAULT 0"),
            ("default_deductions", "NUMERIC(12, 2) DEFAULT 0"),
            (
                "branch_id",
                "INTEGER REFERENCES branches(id) ON DELETE SET NULL"
                if dialect != "sqlite"
                else "INTEGER",
            ),
            (
                "position_id",
                "INTEGER REFERENCES positions(id) ON DELETE SET NULL"
                if dialect != "sqlite"
                else "INTEGER",
            ),
            (
                "reporting_manager_id",
                "INTEGER REFERENCES employees(id) ON DELETE SET NULL"
                if dialect != "sqlite"
                else "INTEGER",
            ),
            (
                "shift_id",
                "INTEGER REFERENCES shifts(id) ON DELETE SET NULL"
                if dialect != "sqlite"
                else "INTEGER",
            ),
        ],
        "timetables": [
            ("timetable_type", "VARCHAR DEFAULT 'Normal'"),
            ("rollover_cutoff_time", "TIME DEFAULT '04:00:00'"),
        ],
        "attendance": [
            (
                "shift_id",
                "INTEGER REFERENCES shifts(id) ON DELETE SET NULL"
                if dialect != "sqlite"
                else "INTEGER",
            ),
            (
                "device_id",
                "INTEGER REFERENCES biometric_devices(id) ON DELETE SET NULL"
                if dialect != "sqlite"
                else "INTEGER",
            ),
            ("worked_minutes", "INTEGER"),
            ("late_minutes", "INTEGER DEFAULT 0"),
            ("early_out_minutes", "INTEGER DEFAULT 0"),
            ("overtime_minutes", "INTEGER DEFAULT 0"),
            ("source", "VARCHAR DEFAULT 'Manual'"),
            ("is_missed_punch", "BOOLEAN DEFAULT FALSE"),
            ("is_manual_punch", "BOOLEAN DEFAULT FALSE"),
            ("is_locked", "BOOLEAN DEFAULT FALSE"),
            (
                "locked_at",
                "TIMESTAMPTZ" if dialect != "sqlite" else "DATETIME",
            ),
            ("rule_snapshot_json", "TEXT"),
        ],
    }

    with engine.begin() as conn:
        for table_name, column_defs in alter_specs.items():
            if table_name not in existing_tables:
                continue
            existing_cols = {col["name"] for col in inspector.get_columns(table_name)}
            for col_name, col_type in column_defs:
                if col_name not in existing_cols:
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_type}")
                    )

