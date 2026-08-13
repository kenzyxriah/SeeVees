from fastapi import APIRouter, Request
from pydantic import BaseModel, Field, ConfigDict

from common.api_response import generate_response, generate_route_error_response
from common.logger import logger
from core.limiter import limiter
from services.candidate_service import ensure_valid_token
from lib.ast_check.util.lint import lint_python
from lib.ast_check import run as ast_run
from typing import Optional

router = APIRouter(prefix="/api/v1/validation", tags=["Code Validation"])


class PythonLintRequest(BaseModel):
    code: str = Field(..., min_length=0, max_length=20000)
    token: str = Field(..., min_length=1)
    session_token: Optional[str]

    model_config = ConfigDict(extra="forbid")

class RunCodeRequest(BaseModel):
    code: str = Field(..., min_length=0, max_length=20000)
    token: str = Field(..., min_length=1)
    session_token: Optional[str]

    model_config = ConfigDict(extra="forbid")


@router.post("/python-lint")
@limiter.limit("120/minute")
async def python_lint(request: Request, payload: PythonLintRequest):
    try:
        if not payload.session_token:
            await ensure_valid_token(payload.token)
        entity = {"diagnostics": lint_python(payload.code)}
        return generate_response(succeeded=True, entity=entity, message="Python lint complete")
    except Exception as e:
        return generate_route_error_response(
            route_label="Error linting python",
            exc=e,
            fallback_message="Could not lint python snippet.",
        )
        
@router.post("/run-code")
@limiter.limit("30/minute")
async def run_code(request: Request, payload: RunCodeRequest):
    """
    Execute a candidate's Python snippet
    """
    result = None
    try:
        if not payload.session_token:
            await ensure_valid_token(payload.token)
        result = await ast_run(payload.code)
        return generate_response(entity=result, message="Code executed successfully")
    except Exception as e:
        logger.exception("Failed to run code snippet")
        if isinstance(result, dict) and result["stdout"] == "blocked":
            fallback_message = "Code attempt blocked"
        else: 
            fallback_message = "Could not run code snippet."
        return generate_route_error_response(route_label="Error running code", exc=e,
            fallback_message=fallback_message,
        )
