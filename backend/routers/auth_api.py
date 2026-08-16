from fastapi import APIRouter, Depends, status, HTTPException, Request, Cookie, BackgroundTasks
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel, Field, ConfigDict
from typing import Optional
import urllib.parse

from common.api_response import generate_response, generate_error_response, generate_route_error_response
from common import shared
from common.logger import logger
from core.database import get_db
from core.limiter import limiter
from models.user import RoleEnum, User as DbUser
from services.auth_service import (
    register_user, 
    authenticate_user, 
    authenticate_google_user, 
    logout_user,
    fetch_token, 
    generate_refresh_token, 
    get_refresh_token_payload,
    
)
from services.password_reset_service import request_password_reset, process_password_reset
from services.email_service import send_password_reset_email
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
MAX_AGE = 365 * 10 * 24 * 3600


router = APIRouter(prefix=COOKIE_PATH, tags=["Authentication"])


class RegisterRequest(BaseModel):
    email: str
    password: str
    first_name: str
    last_name: str
    role: RoleEnum

    model_config = ConfigDict(extra="forbid")


class LoginRequest(BaseModel):
    email: str
    password: str

    model_config = ConfigDict(extra="forbid")


class ForgotPasswordRequest(BaseModel):
    email: str

    model_config = ConfigDict(extra="forbid")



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
        response = generate_response(entity=entity, message="User registered and logged in successfully")
        
        response.set_cookie(
            value=refresh_token,
            max_age=MAX_AGE,
            **COOKIE_SETTINGS
        )
        return response
    except Exception as e:
        logger.exception("An unexpected error occurred during user registration")
        return generate_route_error_response(route_label="Error registering user", exc=e,
            fallback_message="Could not register user.",
            allowed_details={"User with this email already exists"},
        )


@router.post("/login")
@limiter.limit("5/minute")
async def login(request: Request, payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    """
    Authenticate a user by email and password, returning an access token.
    """
    redis_key_lock = f"lockout:{payload.email}"
    redis_key_fail = f"failed_attempts:{payload.email}"

    is_locked = await shared.redis_client.get(redis_key_lock)
    if is_locked:
        return generate_error_response(
            exception_error="IP temporarily locked",
            status_code=status.HTTP_423_LOCKED,
            message="IP locked out due to multiple failed login attempts. Try again in 15 minutes."
        )

    try:
        token_data = await authenticate_user(
            db=db,
            email=payload.email,
            password=payload.password
        )
        access_token = token_data["access_token"]
        refresh_token = token_data["refresh_token"]
        
        await shared.redis_client.delete(redis_key_fail)
        await shared.redis_client.delete(redis_key_lock)

        entity = {"access_token": access_token, "token_type": "bearer"}
        response = generate_response(entity=entity, message="User authenticated successfully")
        
        response.set_cookie(
            value=refresh_token,
            max_age=MAX_AGE,
            **COOKIE_SETTINGS
        )
        return response
    except Exception as e:
        fails = await shared.redis_client.incr(redis_key_fail)
        if fails == 1:
            await shared.redis_client.expire(redis_key_fail, 900)
        if fails >= 5:
            await shared.redis_client.setex(redis_key_lock, 900, "1")
            await shared.redis_client.delete(redis_key_fail)

        logger.exception("An unexpected error occurred during user authentication")
        return generate_route_error_response(route_label="Error authenticating user", exc=e,
            fallback_message="Could not authenticate user.",
            allowed_details={"Invalid email or password"},
        )


@router.get("/google/login")
async def google_login():
    """
    Redirect the user to Google's OIDC consent screen to sign in with Google.
    """
    state = generate_oauth_state()
    await shared.redis_client.setex(f"oauth_state:{state}", 600, "1")

    response = RedirectResponse(url=get_google_auth_url(state), status_code=status.HTTP_303_SEE_OTHER)
    response.set_cookie(
        key="oauth_state",
        value=state,
        max_age=600,
        httponly=True,
        samesite="lax",
        secure=ENVIRONMENT != "local",
        path="/",
    )
    return response


@router.get("/google/callback")
async def google_callback(
    request: Request,
    code: str,
    state: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Handle Google's OIDC callback: verify the ID token and log the user in,
    or redirect back to login if no matching account exists.
    """
    cookie_state = request.cookies.get("oauth_state")
    cached_state = await shared.redis_client.get(f"oauth_state:{state}")
    if not cookie_state or cookie_state != state or not cached_state:
        encoded = urllib.parse.quote("Invalid Google sign-in session. Please try again.")
        return RedirectResponse(url=f"/#/login?error={encoded}", status_code=status.HTTP_303_SEE_OTHER)

    await shared.redis_client.delete(f"oauth_state:{state}")

    try:
        token_data = await exchange_code_for_id_token(code)
        id_token = token_data.get("id_token")
        claims = await verify_id_token(id_token)
        if not claims or not claims.get("email"):
            raise HTTPException(status_code=400, detail="Unable to verify Google sign-in")

        token_response = await authenticate_google_user(db=db, email=claims["email"])
        response = RedirectResponse(url="/", status_code=status.HTTP_303_SEE_OTHER)
        response.set_cookie(
            value=token_response["refresh_token"],
            max_age=MAX_AGE,
            **COOKIE_SETTINGS
        )
        return response
    except Exception as e:
        logger.exception("Google sign-in failed")
        detail = getattr(e, "detail", "Google sign-in failed. Please try again.")
        encoded = urllib.parse.quote(str(detail))
        return RedirectResponse(url=f"/#/login?error={encoded}", status_code=status.HTTP_303_SEE_OTHER)


@router.post("/refresh")
async def refresh(refresh_token: Optional[str] = Cookie(None), db: AsyncSession = Depends(get_db)):
    """
    Refresh the access token using the refresh token from HttpOnly cookie.
    """
    try:
        if not refresh_token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token missing"
            )

        payload = await get_refresh_token_payload(refresh_token)
        if not payload:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type: use refresh")

        user_id = payload["user_id"]
        role = payload["role"]
        email = payload["email"]

        stmt = select(DbUser).where(DbUser.id == user_id)
        result = await db.execute(stmt)
        user = result.scalar_one_or_none()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account no longer exists."
            )
        # occurs when user has explicitly logged out ::dont remove
        if payload.get("token_version") != user.token_version:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired refresh token"
            )

        new_refresh_token = generate_refresh_token(user_id=user_id, role=role, email=email, token_version=user.token_version)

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
    except Exception as e:
        logger.exception("Error refreshing token")
        response = generate_route_error_response(route_label="Error refreshing token",exc=e,
            fallback_message="Could not refresh token", 
            allowed_details=["Refresh token missing", "Invalid or expired refresh token", 
            "User account no longer exists."]
        )
        response.delete_cookie(**COOKIE_SETTINGS)
        return response


@router.post("/logout")
async def logout(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Logout user by deleting refresh token from Redis and clearing the cookie.
    """
    await logout_user(db, current_user.user_id)

    response = generate_response(
        succeeded=True,
        entity={},
        message="Logged out successfully"
    )
    response.delete_cookie(**COOKIE_SETTINGS)
    return response


@router.post("/forgot-password")
@limiter.limit("3/day")
async def forgot_password(
    request: Request,
    payload: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db)
):
    """
    Request a password reset. Sends an email with temporary password and verification link.
    """
    try:
        reset_link, default_password = await request_password_reset(db=db, email=payload.email)
        background_tasks.add_task(send_password_reset_email, to_email=payload.email, 
                                  reset_link=reset_link, default_password=default_password)
        return generate_response(succeeded=True, entity={}, message="Password reset email to be sent successfully")

    except Exception as e:
        logger.exception("An unexpected error occurred during forgot password request")
        return generate_route_error_response(route_label="Error requesting password reset", exc=e,
            fallback_message="Could not request password reset.",
            allowed_details={"User with this email does not exist"},
        )


@router.get("/reset-password")
async def reset_password(token: str, db: AsyncSession = Depends(get_db)):
    """
    Reset password link landing. Updates database, clears Redis token, logs the user in,
    and redirects to the frontend dashboard.
    """
    try:
        token_data = await process_password_reset(db=db, token=token)
        refresh_token = token_data["refresh_token"]
        
        response = RedirectResponse(url="/", status_code=status.HTTP_303_SEE_OTHER)
        response.set_cookie(
            value=refresh_token,
            max_age=MAX_AGE,
            **COOKIE_SETTINGS
        )
        return response
    except Exception as e:
        detail = getattr(e, "detail", str(e))
        logger.exception("An unexpected error occurred during password reset execution")

        encoded_err = urllib.parse.quote(detail)
        return RedirectResponse(url=f"/#/login?error={encoded_err}", status_code=status.HTTP_303_SEE_OTHER)



