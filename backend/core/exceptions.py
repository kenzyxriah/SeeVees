import traceback
from fastapi import Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from common.logger import logger
from common.api_response import generate_error_response
from core.config import ENVIRONMENT


ERROR_MESSAGE_MAP = {
    status.HTTP_400_BAD_REQUEST: "Invalid request",
    status.HTTP_401_UNAUTHORIZED: "Authentication required",
    status.HTTP_403_FORBIDDEN: "You do not have permission to perform this action",
    status.HTTP_404_NOT_FOUND: "Resource not found",
    status.HTTP_422_UNPROCESSABLE_CONTENT: "Invalid request payload",
    status.HTTP_429_TOO_MANY_REQUESTS: "Too many requests. Please try again later",
    status.HTTP_500_INTERNAL_SERVER_ERROR: "Internal server error",
}


async def global_exception_handler(request: Request, exc: Exception):
    """
    Global safety-net exception handler for unhandled exceptions in routes.

    Args:
        request (Request): Incoming FastAPI HTTP request.
        exc (Exception): The raised exception.

    Returns:
        JSONResponse: Standardized error response payload.
    """
    status_code = 500
    detail_msg = "Internal server error"
    error_message = "Internal server error"
    
    if isinstance(exc, StarletteHTTPException):
        status_code = exc.status_code
        error_message = str(exc.detail) if hasattr(exc, "detail") else str(exc)
        detail_msg = ERROR_MESSAGE_MAP.get(status_code, detail_msg)
    elif isinstance(exc, RequestValidationError):
        status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
        error_message = str(jsonable_encoder(exc.errors()))
        detail_msg = ERROR_MESSAGE_MAP[status_code]


    error_trace = "".join(traceback.format_exception(exc))

    msg = f"Environment: {ENVIRONMENT}\nMethod: {request.method}\nURL: {request.url}\nError: {status_code}\n\n{error_trace}"

    logger.error(msg)

    return generate_error_response(
        exception_error=error_message,
        status_code=status_code,
        message=detail_msg
    )
