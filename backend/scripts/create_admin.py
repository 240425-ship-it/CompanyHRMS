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


def create_admin():
    """Interactively create an Admin user in the configured database."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        username = input("Admin username [admin]: ").strip() or "admin"
        email = input("Admin email: ").strip()
        if not email:
            print("Email is required.")
            return

        existing = db.query(User).filter(
            (User.username == username) | (User.email == email)
        ).first()
        if existing:
            print("A user with this username or email already exists.")
            return

        password = getpass("Password (min 8 chars): ")
        confirm = getpass("Confirm password: ")
        if password != confirm:
            print("Passwords do not match.")
            return
        if len(password) < 8:
            print("Password must contain at least 8 characters.")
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

