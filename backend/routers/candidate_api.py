import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, BackgroundTasks, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field, ConfigDict

from common.api_response import generate_response, generate_error_response, generate_route_error_response
from common.logger import logger
from common import shared
from core.database import get_db
from core.limiter import limiter
from services.candidate_service import (
    ensure_valid_token,
    get_assessment_instructions,
    get_assigned_test_by_token,
    save_assessment_draft,
    submit_test_answers,
    get_candidate_submission_result,
    verify_share_link
)
from services.email_service import send_submission_result_email

router = APIRouter(prefix="/api/v1/assessment", tags=["Assessment"])


class SubmitAnswersRequest(BaseModel):
    token: str = Field(..., min_length=1)
    answers: dict[str, str] = Field(..., min_length=1)

    model_config = ConfigDict(extra="forbid")


class SaveDraftRequest(BaseModel):
    token: str = Field(..., min_length=1)
    answers: dict[str, str] = Field(..., min_length=1)

    model_config = ConfigDict(extra="forbid")


class AssessmentRequest(BaseModel):
    token: str = Field(..., min_length=1)

    model_config = ConfigDict(extra="forbid")

class ClaimShareLinkRequest(BaseModel):
    test_id: int
    email: str
    password: Optional[str] = None
    expires_at: str
    signature: str
    pwd_hash: Optional[str] = None

    model_config = ConfigDict(extra="forbid")


@router.post("/instructions")
async def fetch_instructions(
    request: AssessmentRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve assessment details/metadata before the test starts.
    """
    try:
        data = await get_assessment_instructions(db=db, token=request.token)
        return generate_response(entity=data, message="Instructions retrieved successfully")
    except Exception as e:
        logger.exception("Failed to retrieve instructions")
        return generate_route_error_response(route_label="Error retrieving assessment instructions", exc=e,
            fallback_message="Could not retrieve assessment instructions.",
            allowed_details=["Invalid assessment token", "Assessment link has expired",
                                        "This assessment has already been submitted"]
        )

@router.post("/claim")
async def claim_share_link(
    payload: ClaimShareLinkRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Validate a signed shareable test link, verify optional password, and register candidate.
    """
    try:
        registration_result = await verify_share_link(
            db=db,
            test_id=payload.test_id,
            email=payload.email,
            password=payload.password,
            expires_at_str=payload.expires_at,
            signature=payload.signature,
            pwd_hash=payload.pwd_hash
        )
        return generate_response(
            entity=registration_result,
            message="Share link claimed successfully"
        )
    except Exception as e:
        logger.exception("Failed to claim share link")
        return generate_route_error_response(route_label="Error claiming share link", exc=e,
            fallback_message="Could not claim share link.",
            allowed_details=["The registration link is invalid or has been modified", "The registration link has expired",
                             "Invalid test password", "The requested test does not exist"
                             ]
        )


@router.post("/take")
async def take_assessment(
    request: AssessmentRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve an assigned test by unique access token.
    """
    try:
        test_data = await get_assigned_test_by_token(db=db, token=request.token)
        expires_at = test_data["expires_at"]
        ex = max(60, int((expires_at - datetime.now(timezone.utc)).total_seconds()))
        await shared.redis_client.set(f"test_token:{request.token}", "1", ex=ex)
        return generate_response(entity=test_data, message="Assessment retrieved successfully")
    except Exception as e:
        logger.exception("Failed to retrieve assessment")
        return generate_route_error_response(route_label="Error retrieving assessment",exc=e,
            fallback_message="Could not retrieve assessment.",
            allowed_details=["Invalid assessment token", "Assessment link has expired",
                            "This assessment has already been submitted", "Failed to initialize test session"]
        )


@router.post("/save-draft")
async def save_draft(
    payload: SaveDraftRequest,
):
    """
    Save progress draft for questions.
    """
    try:
        await ensure_valid_token(payload.token)
        await save_assessment_draft(token=payload.token, answers=payload.answers)
        return generate_response(entity=None, message="Draft saved successfully")
    except Exception as e:
        logger.exception("Failed to save draft")
        return generate_route_error_response(route_label="Error saving draft",exc=e,
            fallback_message="Could not save draft.",
            allowed_details=["Assessment time has expired","Active test session not found or expired"
                             "Assessment has already been submitted. Multiple submissions are prohibited."]
        )


@router.post("/submit")
async def submit_assessment(
    request: SubmitAnswersRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db)
):
    """
    Submit answers for an assigned test. The token identifies the assignment.
    On success, sends candidate a result link email in the background.
    """
    try:
        submission, test_title = await submit_test_answers(
            db=db,
            token=request.token,
            answers=request.answers,
        )

        background_tasks.add_task(
            send_submission_result_email,
            candidate_email=submission.candidate_email,
            test_title=test_title,
            submission_id=str(submission.id),
        )

        return generate_response(
            entity={
                "submission_id": str(submission.id),
                "score": submission.score,
                "is_passed": submission.is_passed,
                "submitted_at": submission.submitted_at,
            },
            message="Assessment submitted successfully"
        )
    except Exception as e:
        logger.exception("Failed to submit assessment")
        return generate_route_error_response(route_label="Error submitting assessment",exc=e,
            fallback_message="Could not submit assessment.",
            allowed_details=["Assessment link has expired","Invalid assessment token"
                             "Assessment has already been submitted. Multiple submissions are prohibited."]
        )


@router.get("/result/{submission_id}")
async def get_assessment_result(
    submission_id: uuid.UUID,
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve submission result by submission ID.
    """
    try:
        submission = await get_candidate_submission_result(db=db, submission_id=submission_id)
        return generate_response(entity=submission, message="Submission result retrieved successfully")
    except Exception as e:
        logger.exception("Failed to retrieve submission result")
        return generate_route_error_response(route_label="Error retrieving submission result",exc=e,
            fallback_message="Could not retrieve submission result.",
            allowed_details=["Submission not found"]
        )

