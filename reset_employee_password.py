from getpass import getpass
from passlib.context import CryptContext

from backend.database.connection import SessionLocal
from backend.models.user import User

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def reset_password():
    db = SessionLocal()

    try:
        username = "hrms_user_new"

        user = db.query(User).filter(
            User.username == username
        ).first()

        if user is None:
            print("Employee account not found.")
            return

        new_password = getpass("Enter new password: ")
        confirm_password = getpass("Confirm new password: ")

        if len(new_password) < 8:
            print("Password must contain at least 8 characters.")
            return

        if new_password != confirm_password:
            print("Passwords do not match.")
            return

        user.hashed_password = pwd_context.hash(new_password)
        db.commit()

        print("Employee password reset successfully!")

    except Exception as error:
        db.rollback()
        print("Error:", error)

    finally:
        db.close()


if __name__ == "__main__":
    reset_password()
