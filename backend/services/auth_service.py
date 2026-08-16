from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from fastapi import HTTPException

from common.logger import logger
from common.crypto import Crypto
from models.user import User, RoleEnum
from core.auth import (
    fetch_token, 
    generate_refresh_token, 
    get_refresh_token_payload, 
    delete_access_token
)


async def register_user(
    db: AsyncSession,
    email: str,
    password: str,
    first_name: str,
    last_name: str,
    role: RoleEnum,
) -> dict[str, str]:
    """
    Register a new user in the database and automatically logs them in.

    Args:
        db (AsyncSession): Database session.
        email (str): User's email address.
        password (str): Plaintext password.
        first_name (str): First name.
        last_name (str): Last name.
        role (RoleEnum): User role (ADMIN, EMPLOYER).

    Returns:
        dict[str, str]: Dictionary containing access_token and token_type.

    Raises:
        ValueError: If email is already registered.
    """
    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    if result.scalar_one_or_none():
        logger.warning(f"Registration failed: Email {email} already exists")
        raise HTTPException(status_code=400,detail="User with this email already exists")

    hashed_pwd = Crypto.hash_password(password)
    user = User(
        email=email,
        password_hash=hashed_pwd,
        first_name=first_name,
        last_name=last_name,
        role=role,
        username=None
    )

    db.add(user)
    await db.flush()
    await db.refresh(user)
    token_kwargs = {"user_id": str(user.id), "role": user.role, "email": user.email}
    token = await fetch_token(**token_kwargs)
    refresh_token = generate_refresh_token(**token_kwargs, token_version=user.token_version)
    logger.info(f"User registered successfully and logged in: {user.email} with role {user.role}")

    return {"access_token": token, "refresh_token": refresh_token, "token_type": "bearer"}




async def authenticate_user(
    db: AsyncSession,
    email: str,
    password: str,
) -> dict[str, str]:
    """
    Authenticate a user by email and password, returning an access token.

    Args:
        db (AsyncSession): Database session.
        email (str): User's email address.
        password (str): Plaintext password.

    Returns:
        dict[str, str]: Dictionary containing access_token and token_type.

    Raises:
        ValueError: If authentication fails due to invalid credentials.
    """
    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user or not Crypto.verify_password(password, user.password_hash):
        logger.error(f"Failed login attempt for email: {email}")
        raise HTTPException(status_code=401,detail="Invalid email or password")

    token_kwargs = {"user_id": str(user.id), "role": user.role, "email": user.email}
    token = await fetch_token(**token_kwargs)
    refresh_token = generate_refresh_token(**token_kwargs, token_version=user.token_version)
    logger.info(f"User authenticated successfully: {user.email}")

    return {"access_token": token, "refresh_token": refresh_token, "token_type": "bearer"}


async def authenticate_google_user(
    db: AsyncSession,
    email: str,
) -> dict[str, str]:
    """
    Authenticate a user by a verified Google email, returning an access token.

    Args:
        db (AsyncSession): Database session.
        email (str): Verified email address from Google's ID token.

    Returns:
        dict[str, str]: Dictionary containing access_token and token_type.

    Raises:
        HTTPException: If no account exists for the provided email.
    """
    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        logger.warning(f"Google login failed: no account for {email}")
        raise HTTPException(status_code=404, detail="No account found with this email. Please register using our signup form first.")

    token_kwargs = {"user_id": str(user.id), "role": user.role, "email": user.email}
    token = await fetch_token(**token_kwargs)
    refresh_token = generate_refresh_token(**token_kwargs, token_version=user.token_version)
    logger.info(f"User authenticated via Google: {user.email}")

    return {"access_token": token, "refresh_token": refresh_token, "token_type": "bearer"}


async def logout_user(db: AsyncSession, user_id: str) -> None:
    """
    Invalidate user session on logout by deleting active access token from Redis and incrementing token_version.
    """
    await delete_access_token(user_id)
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if user:
        user.token_version += 1
        db.add(user)
        await db.commit()
