from datetime import datetime, timedelta, timezone
from typing import Any, Optional, Literal, get_args
from pydantic import BaseModel
from fastapi import HTTPException, Depends, Header
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import jwt, uuid, secrets, json
from jwt.algorithms import RSAAlgorithm
import urllib.parse

from common import shared
from common.logger import logger
from .config import SECRET_KEY, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI

security = HTTPBearer()

Role = Literal["ADMIN", "EMPLOYER", "USER"]

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
GOOGLE_ISSUER = "https://accounts.google.com"
OIDC_SCOPES = "openid email profile"

class User(BaseModel):
    user_id: uuid.UUID
    role: Role
    email: str



async def fetch_token(
    user_id: str,
    role: Role,
    email: str
) -> str:
    """
    Retrieve an active access token from Redis cache or generate and cache a new JWT.

    Args:
        user_id (str): Unique user identifier.
        role (Role): User role string ('ADMIN', 'EMPLOYER').
        email (str): User's email address.

    Returns:
        str: Encoded JWT access token.
    """
    key = f"token:{user_id}"
    cached_token = await shared.redis_client.get(key)
    if cached_token:
        return cached_token

    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=60)
    payload = {"user_id": user_id, "role": role, "exp": expire, "iat": now, "email": email, "type": "access"}
    token = jwt.encode(payload, SECRET_KEY, algorithm="HS256")

    await shared.redis_client.set(key, token, ex=3600)

    return token


async def get_dev_token(user_id: str = "dev_user_1", role: Role = "ADMIN", email: str = "dev@example.com") -> str:
    return await fetch_token(user_id=user_id, role=role, email=email)


async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> User:
    """
    FastAPI dependency that decodes the HTTP Bearer token and returns the current user context.

    Args:
        credentials (HTTPAuthorizationCredentials): Authorization header credentials.

    Returns:
        User: Authenticated User model instance.

    Raises:
        HTTPException: If token is missing, expired, or invalid.
    """
    try:
        token = credentials.credentials.removeprefix("Bearer ").strip()

        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=["HS256"]
        )

        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token: incorrect token type")
            
        user_id: str = payload.get("user_id")
        if not user_id or not isinstance(user_id, str):
            raise HTTPException(status_code=401, detail="Invalid token: missing user_id")

        role: str = payload.get("role")
        if not role or role not in get_args(Role):
            raise HTTPException(status_code=401, detail="Invalid token: missing or invalid role")

        email: str = payload.get("email")
        if not email or not isinstance(email, str):
            raise HTTPException(status_code=401, detail="Invalid token: missing or invalid email")
 
        if await shared.redis_client.get(f"token:{user_id}") != token:
            raise HTTPException(status_code=401, detail="Session has expired")

        return User(
            user_id=user_id,
            role=role,
            email=email
        )

    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.PyJWTError as e:
        raise HTTPException(status_code=401, detail=f"Invalid authentication token: {e}")


def require_role(allowed_roles: list[Role]):
    """
    FastAPI dependency factory that restricts endpoint access based on user roles.

    Args:
        allowed_roles (list[Role]): Permitted role values allowed to access the endpoint.

    Returns:
        Callable: Dependency function verifying current user role against allowed roles.
    """
    async def dependency(current_user: User = Depends(get_current_user)):
        if current_user.role not in allowed_roles:
            raise HTTPException(status_code=403, detail="Forbidden: Insufficient role permissions")
        return current_user

    return dependency


def generate_refresh_token(user_id: str, role: Role, email: str, token_version: int) -> str:
    """
    Generate a signed JWT for use as a refresh token (no expiration, continuous login).

    Args:
        user_id (str): The user ID associated with the refresh token.
        role (Role): The role associated with the refresh token.
        email (str): The email associated with the refresh token.
        token_version (int): The session/token version tracking active sessions.

    Returns:
        str: Encoded JWT refresh token.
    """
    now = datetime.now(timezone.utc)
    payload = {
        "user_id": user_id,
        "role": role,
        "email": email,
        "token_version": token_version,
        "iat": now,
        "type": "refresh"
    }
    return jwt.encode(payload, SECRET_KEY, algorithm="HS256")



async def get_refresh_token_payload(refresh_token: str) -> Optional[dict]:
    """
    Retrieve user payload associated with the refresh token by decoding the signed JWT.

    Args:
        refresh_token (str): The refresh token to retrieve.

    Returns:
        Optional[dict]: The user payload associated with the refresh token.
    """
    payload = jwt.decode(refresh_token, SECRET_KEY, algorithms=["HS256"])
    if payload.get("type") != "refresh":
        return None
    return payload


async def delete_access_token(user_id: str) -> None:
    """
    Delete the active access token from Redis cache.
    """
    key = f"token:{user_id}"
    await shared.redis_client.delete(key)



def get_google_auth_url(state: str) -> str:
    """
    Generate the authorization URL to redirect users to Google's OIDC consent page.

    Args:
        state (str): Unique anti-forgery state token to mitigate CSRF attacks.

    Returns:
        str: Fully formatted URL string with query parameters.
    """
    params = {
        "client_id": GOOGLE_CLIENT_ID,
        "redirect_uri": GOOGLE_REDIRECT_URI,
        "response_type": "code",
        "scope": OIDC_SCOPES,
        "state": state,
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH_URL}?{urllib.parse.urlencode(params)}"


async def exchange_code_for_id_token(code: str) -> dict[str, Any]:
    """
    Exchange the authorization code received from Google for an access and ID token.

    Args:
        code (str): Authorization code returned by Google callback.

    Returns:
        dict[str, Any]: Parsed JSON response containing id_token and access_token.
    """
    payload = {
        "code": code,
        "client_id": GOOGLE_CLIENT_ID,
        "client_secret": GOOGLE_CLIENT_SECRET,
        "redirect_uri": GOOGLE_REDIRECT_URI,
        "grant_type": "authorization_code",
    }
    response = await shared.http_client.post(GOOGLE_TOKEN_URL, data=payload)
    if response.status_code != 200:
        logger.error(f"Google token exchange failed. Status: {response.status_code}, Response: {response.text}")
        raise ValueError("Google token exchange failed")
    return response.json()


async def verify_id_token(id_token: str) -> Optional[dict[str, Any]]:
    """
    Verify the signature and claims of the Google ID token using Google's public JWKS.

    Args:
        id_token (str): JWT ID token string from Google.

    Returns:
        Optional[dict[str, Any]]: Validated token claims if verification passes, else None.
    """
    try:
        cached_jwks = await shared.redis_client.get("google_jwks")
        if cached_jwks:
            jwks = json.loads(cached_jwks)
        else:
            res = await shared.http_client.get(GOOGLE_JWKS_URL)
            jwks = res.json().get("keys", [])
            await shared.redis_client.set("google_jwks", json.dumps(jwks), ex=86400)

        header = jwt.get_unverified_header(id_token)
        keys = [k for k in jwks if k.get("kid") == header.get("kid")]
        key = keys[0] if keys else None
        if not key:
            logger.warning("Google ID token key id not found in JWKS")
            return None

        public_key = RSAAlgorithm.from_jwk(key)
        claims = jwt.decode(
            id_token,
            public_key,
            algorithms=["RS256"],
            audience=GOOGLE_CLIENT_ID,
            issuer=GOOGLE_ISSUER,
        )
        if not claims.get("email_verified"):
            logger.warning(f"Google ID token email not verified for {claims.get('email')}")
            return None
        return claims
    except Exception as e:
        logger.exception(f"Failed to verify Google ID token: {e}")
        return None


def generate_oauth_state() -> str:
    """
    Generate a cryptographically secure random UUID string for OIDC state parameters.

    Returns:
        str: Generated UUID string.
    """
    return str(uuid.uuid4())



