
from getpass import getpass

from backend.database.connection import SessionLocal
from backend.models import User
from passlib.context import CryptContext

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)

db = SessionLocal()

try:
    admin = db.query(User).filter(
        User.username == "admin"
    ).first()

    if admin is None:
        print("Admin account not found.")
    else:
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
