from typing import Optional
from fastapi import HTTPException, status
from litellm.exceptions import (
    AuthenticationError,
    RateLimitError,
    ContextWindowExceededError,
    APIConnectionError,
    ServiceUnavailableError,
    BadGatewayError,
    InternalServerError,
    PermissionDeniedError,
    NotFoundError,
    APIError,
)

def format_message(msg):
    
    if isinstance(msg, list) and len(msg) > 0 and isinstance(msg[0], dict) and "role" in msg[0]:
        return msg
    
    if isinstance(msg, dict) and "role" in msg and "content" in msg:
        return [msg]
    
    if isinstance(msg, str):
        return [{"role": "user", "content": msg}]

    # List of content blocks (all dicts with "type")
    elif isinstance(msg, list) and all(isinstance(i, dict) and "type" in i for i in msg):
        return [{"role": "user", "content": msg}]

    elif isinstance(msg, list) and all(isinstance(i, str) for i in msg):
        return [{"role": "user", "content": [{"type": "text", "text": i} for i in msg]}]

    else:
        raise TypeError(f"Unsupported message type: {type(msg)}")

def extract_validation_failed(exc: Exception) -> Optional[str]:
    """
    Return the malformed generation from a structured-output validation error `json_validate_failed`.

    Args:
        exc (Exception): The exception raised by the provider.

    Returns:
        Optional[str]: The failed generation text, or None if not a JSON validation failure.
    """
    error = (getattr(exc, "body", None) or {}).get("error") or {}
    if error.get("code") != "json_validate_failed":
        return None
    failed = error.get("failed_generation")
    return failed if isinstance(failed, str) and failed.strip() else None


def map_provider_error(exc: Exception) -> HTTPException:
    """
    Map a provider (LiteLLM/OpenAI) error to a user-facing HTTPException with a proper status code.

    Args:
        exc (Exception): The exception raised by the LLM provider.

    Returns:
        HTTPException: Status-coded exception describing the provider failure.
    """
    if isinstance(exc, RateLimitError):
        return HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Rate limited by the AI provider. Please try again in a moment.")
    if isinstance(exc, AuthenticationError):
        return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="AI provider authentication failed.")
    if isinstance(exc, PermissionDeniedError):
        return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="AI provider permission denied.")
    if isinstance(exc, NotFoundError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AI provider resource not found.")
    if isinstance(exc, ContextWindowExceededError):
        return HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="Request too large for the AI provider context window.")
    if isinstance(exc, (APIConnectionError, ServiceUnavailableError, BadGatewayError, InternalServerError, APIError)):
        return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="AI provider is unavailable. Please try again later.")
        
    return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="AI provider request failed. Please try again later.")