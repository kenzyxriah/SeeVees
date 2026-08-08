import json
import secrets
import string
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from fastapi import HTTPException, status

from common import shared
from common.logger import logger
from common.crypto import Crypto
from models.user import User
from core.config import BASE_URL
from core.auth import fetch_token, generate_refresh_token, store_refresh_token


def generate_temp_password(length: int = 10) -> str:
    """
    Generate a random alphanumeric temporary password.

    Args:
        length (int): Length of the generated password. Defaults to 10.

    Returns:
        str: A randomly generated plain-text password.
    """
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


async def request_password_reset(db: AsyncSession, email: str) -> tuple[str, str]:
    """
    Verify the user's email exists, create a temporary credentials payload,
    cache it in Redis with an expiration, and return the reset link and default password.

    Args:
        db (AsyncSession): Database session.
        email (str): The email address of the requesting user.

    Returns:
        tuple[str, str]: A tuple containing (reset_link, default_password).

    Raises:
        HTTPException: If the user does not exist in the database (404).
    """
    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        logger.warning(f"Password reset request failed: email {email} not found")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User with this email does not exist"
        )

    token = secrets.token_urlsafe(32)
    default_password = generate_temp_password()

    redis_key = f"reset_token:{token}"
    payload = {
        "email": email,
        "default_password": default_password
    }

    await shared.redis_client.set(redis_key, json.dumps(payload), ex=3600)
    logger.info(f"Password reset token generated and cached for {email}")

    reset_link = f"{BASE_URL}/api/v1/auth/reset-password?token={token}"
    return reset_link, default_password


async def process_password_reset(db: AsyncSession, token: str) -> dict[str, str]:
    """
    Validate the reset token from Redis, hash and save the new password to the database,
    delete the Redis key, and return the authentication tokens for automatic login.

    Args:
        db (AsyncSession): Database session.
        token (str): The unique secure password reset token.

    Returns:
        dict[str, str]: A dictionary containing the access_token, refresh_token, and token_type.

    Raises:
        HTTPException: If Redis is unavailable (500), the token is invalid/expired (400),
            or the user no longer exists in the database (404).
    """

    redis_key = f"reset_token:{token}"
    cached_data = await shared.redis_client.get(redis_key)

    if not cached_data:
        logger.warning(f"Reset attempt failed: invalid or expired token {token}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password reset link is invalid or has expired"
        )

    payload = json.loads(cached_data)
    email = payload["email"]
    default_password = payload["default_password"]

    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        logger.error(f"User {email} from reset token payload no longer exists in DB")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User no longer exists"
        )

    user.password_hash = Crypto.hash_password(default_password)
    db.add(user)
    await db.flush()
    logger.info(f"Password updated successfully in database for user {email}")

    await shared.redis_client.delete(redis_key)
    logger.info(f"Redis reset token {token} successfully nullified")

    access_token = await fetch_token(user_id=str(user.id), role=user.role, email=user.email)
    refresh_token = generate_refresh_token()
    await store_refresh_token(
        refresh_token=refresh_token,
        user_id=str(user.id),
        role=user.role,
        email=user.email
    )
    logger.info(f"User {email} auto-logged in post-reset")

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer"
    }
