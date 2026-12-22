import sys
from getpass import getpass
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from passlib.context import CryptContext

from backend.database.connection import SessionLocal
from backend.models import User

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def reset_admin_password():
    """Interactively reset the password for the 'admin' user."""
    db = SessionLocal()

    try:
        admin = db.query(User).filter(User.username == "admin").first()

        if admin is None:
            print("Admin account not found.")
            return

        print("Admin account found.")
        password = getpass("Enter your new admin password: ")
        confirm = getpass("Confirm your new admin password: ")

        if password != confirm:
            print("Passwords do not match.")
        elif len(password) < 8:
            print("Password must contain at least 8 characters.")
        else:
            admin.hashed_password = pwd_context.hash(password)
            db.commit()
            print("Admin password updated successfully!")
    finally:
        db.close()


if __name__ == "__main__":
    reset_admin_password()

