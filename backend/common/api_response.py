from typing import Any
from fastapi.responses import JSONResponse
from fastapi.encoders import jsonable_encoder

def generate_response(
    succeeded: bool = True,
    entity: dict[str, Any] = None,
    error: str = None,
    exception_error: str = None,
    message: str = None
) -> JSONResponse:
    """
    Helper function to generate a consistent response format.

    :param succeeded: Boolean indicating if the operation was successful.
    :param entity: Dictionary containing details of the entity.
    :param error: String providing information about any error.
    :param exception_error: String detailing any exception error that occurred.
    :param message: String containing a message related to the response.
    :return: JSONResponse representing the response.
    """
    content = {
        "succeeded": succeeded,
        "entity": entity if entity is not None else {},
        "error": error,
        "exceptionError": exception_error,
        "message": message
    }
    return JSONResponse(content=jsonable_encoder(content))

def generate_error_response(exception_error: str, 
                            status_code: int,
                            message: str = None,
                            succeeded: bool = False, 
                            error: bool = True,
                            ) -> JSONResponse:
    """
    Helper function to generate a consistent error response format.

    :param succeeded: Boolean indicating if the operation was successful.
    :param error: String providing information about any error.
    :param exception_error: String detailing any exception error that occurred.
    :param message: Readablemessage related to the error response, to be displayed on UI.
    :param status_code: HTTP status code for the response.
    :return: JSONResponse representing the response.
    """
    content = {
        "succeeded": succeeded,
        "entity": {},
        "error": error,
        "exceptionError": exception_error,
        "message": message or f"Error Processing Request: {exception_error}",
        "statusCode": status_code
    }
    return JSONResponse(status_code=status_code, content=jsonable_encoder(content))


def generate_route_error_response(
    route_label: str,
    exc: Exception,
    status_code: int | None = None,
    fallback_message: str | None = None,
    allowed_details: set[str] | list[str] | tuple[str, ...] | None = None,
) -> JSONResponse:
    """
    Helper function to generate a route-aware error response format.

    :param route_label: Prefix used to identify the route in logs.
    :param exc: Exception raised by the route or service layer.
    :param status_code: Optional HTTP status code override.
    :param fallback_message: Friendly UI message to show when the error detail is not expected.
    :param allowed_details: Optional set of detail strings that should be passed through to the UI.
    :return: JSONResponse representing the response.
    """
    resolved_status = status_code or getattr(exc, "status_code", 500)
    detail = getattr(exc, "detail", str(exc))
    detail_text = str(detail)
    allowed = set(allowed_details or [])

    if allowed and detail_text in allowed:
        message = detail_text
    else:
        message = fallback_message or detail_text
        
    content = {
        "succeeded":False,
        "entity": {},
        "error":True,
        "exceptionError": f"{route_label}: {detail_text}",
        "message": message ,
        "statusCode": resolved_status
    }
    return JSONResponse(status_code=resolved_status, content=jsonable_encoder(content))



