import argparse
import sys
from getpass import getpass
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from passlib.context import CryptContext

from backend.database.connection import Base, SessionLocal, engine
from backend.models import User

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def _prompt_password() -> str | None:
    """Prompt for and validate an admin password interactively."""
    try:
        password = getpass("Password (min 8 chars, hidden while typing): ")
        confirm = getpass("Confirm password: ")
    except Exception:
        password = input("Password (min 8 chars): ")
        confirm = input("Confirm password: ")

    if password != confirm:
        print("Passwords do not match.")
        return None
    if len(password) < 8:
        print("Password must contain at least 8 characters.")
        return None
    if len(password.encode("utf-8")) > 72:
        print("Password cannot exceed 72 bytes.")
        return None
    return password


def create_admin():
    """Create an Admin user interactively or via CLI flags."""
    parser = argparse.ArgumentParser(description="Create an Admin user in CompanyHRMS.")
    parser.add_argument("--username", help="Admin username (default: admin)")
    parser.add_argument("--email", help="Admin email address")
    parser.add_argument("--password", help="Admin password (min 8 chars)")
    args = parser.parse_args()

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        username = (args.username or input("Admin username [admin]: ")).strip() or "admin"
        email = (args.email or input("Admin email: ")).strip()
        if not email:
            print("Email is required.")
            return

        existing = db.query(User).filter(
            (User.username == username) | (User.email == email)
        ).first()
        if existing:
            print("A user with this username or email already exists.")
            return

        if args.password is not None:
            password = args.password
            if len(password) < 8:
                print("Password must contain at least 8 characters.")
                return
            if len(password.encode("utf-8")) > 72:
                print("Password cannot exceed 72 bytes.")
                return
        else:
            password = _prompt_password()
            if password is None:
                return

        admin = User(
            username=username,
            email=email,
            hashed_password=pwd_context.hash(password),
            role="Admin",
            is_active=True,
            employee_id=None,
        )
        db.add(admin)
        db.commit()
        print(f"Admin user '{username}' created successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    create_admin()
