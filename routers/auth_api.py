from fastapi import APIRouter, Depends, status, HTTPException, Request, Cookie
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field
from typing import Optional

from common.api_response import generate_response, generate_error_response
from common.logger import logger
from core.database import get_db
from core.limiter import limiter
from models.user import RoleEnum
from services.auth_service import register_user, authenticate_user
from core.auth import *
from core.config import ENVIRONMENT

COOKIE_PATH = "/api/v1/auth"
COOKIE_SETTINGS = {
    "key": "refresh_token",
    "httponly": True,
    "secure": ENVIRONMENT != "local",
    "samesite": "lax",
    "path": COOKIE_PATH,
}
MAX_AGE = 7 * 24 * 3600


router = APIRouter(prefix=COOKIE_PATH, tags=["Authentication"])


class RegisterRequest(BaseModel):
    email: str
    password: str
    first_name: str
    last_name: str
    role: RoleEnum

    class Config:
        extra = "forbid"


class LoginRequest(BaseModel):
    email: str
    password: str

    class Config:
        extra = "forbid"


@router.post("/register")
@limiter.limit("5/minute")
async def register(request: Request, payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    """
    Register a new user and automatically log them in, returning an access token.
    """
    try:
        token_data = await register_user(
            db=db,
            email=payload.email,
            password=payload.password,
            first_name=payload.first_name,
            last_name=payload.last_name,
            role=payload.role
        )
        access_token = token_data["access_token"]
        refresh_token = token_data["refresh_token"]
        
        entity = {"access_token": access_token, "token_type": "bearer"}
        response = generate_response(
            succeeded=True,
            entity=entity,
            message="User registered and logged in successfully"
        )
        
        response.set_cookie(
            value=refresh_token,
            max_age=7 * 24 * 3600,
            **COOKIE_SETTINGS
        )
        return response
    except HTTPException as e:
        return generate_error_response(
            exception_error=e.detail,
            status_code=e.status_code,
            message=e.detail
        )
    except Exception as e:
        logger.exception("An unexpected error occurred during user registration.\n")
        return generate_error_response(
            exception_error=str(e),
            status_code=500,
            message="Could not complete registration due to a server error"
        )


@router.post("/login")
async def login(request: LoginRequest, db: AsyncSession = Depends(get_db)):
    """
    Authenticate a user by email and password, returning an access token.
    """
    try:
        token_data = await authenticate_user(
            db=db,
            email=request.email,
            password=request.password
        )
        access_token = token_data["access_token"]
        refresh_token = token_data["refresh_token"]
        
        entity = {"access_token": access_token, "token_type": "bearer"}
        response = generate_response(
            succeeded=True,
            entity=entity,
            message="User authenticated successfully"
        )
        
        response.set_cookie(
            value=refresh_token,
            max_age=MAX_AGE,
            **COOKIE_SETTINGS
        )
        return response
    except HTTPException as e:
        return generate_error_response(
            exception_error=e.detail,
            status_code=e.status_code,
            message=e.detail
        )
    except Exception as e:
        logger.exception("An unexpected error occurred during user authentication.\n")
        return generate_error_response(
            exception_error=str(e),
            status_code=500,
            message="Could not complete login due to a server error"
        )


@router.post("/refresh")
async def refresh(refresh_token: Optional[str] = Cookie(None)):
    """
    Refresh the access token using the refresh token from HttpOnly cookie.
    """
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token missing"
        )

    payload = await get_refresh_token_payload(refresh_token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token"
        )

    user_id = payload["user_id"]
    role = payload["role"]
    email = payload["email"]

    new_refresh_token = generate_refresh_token()
    await store_refresh_token(
        refresh_token=new_refresh_token,
        user_id=user_id,
        role=role,
        email=email
    )
    await delete_refresh_token(refresh_token)

    new_access_token = await fetch_token(user_id=user_id, role=role, email=email)

    entity = {"access_token": new_access_token, "token_type": "bearer"}
    response = generate_response(
        succeeded=True,
        entity=entity,
        message="Token refreshed successfully"
    )

    response.set_cookie(
        value=new_refresh_token,
        max_age=MAX_AGE,
        **COOKIE_SETTINGS
    )

    return response


@router.post("/logout")
async def logout(refresh_token: Optional[str] = Cookie(None)):
    """
    Logout user by deleting refresh token from Redis and clearing the cookie.
    """
    response = generate_response(
        succeeded=True,
        entity={},
        message="Logged out successfully"
    )

    if refresh_token:
        payload = await get_refresh_token_payload(refresh_token)
        if payload:
            user_id = payload.get("user_id")
            if user_id:
                await delete_access_token(user_id)

        await delete_refresh_token(refresh_token)

    response.delete_cookie(
        **COOKIE_SETTINGS
    )
    return response


