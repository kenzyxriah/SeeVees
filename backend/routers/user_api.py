import uuid
import os
from fastapi import APIRouter, Depends, BackgroundTasks
from fastapi.responses import StreamingResponse, FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, Literal

from common.api_response import generate_response, generate_error_response, generate_route_error_response
from common.logger import logger
from core.database import get_db
from core.auth import get_current_user, User
from lib.file_utils import markdown_to_file, unlink_temp_file
from services.user_service import get_user_profile, update_user_profile, get_public_user_profile
from services.retrieve_service import get_submission_by_id
from services.user_service import (
    create_test_from_draft as create_test_from_generated_draft,
    get_user_test_questions,
    save_user_test_draft,
    get_user_test_draft,
    submit_user_test,
    get_user_submissions,
    get_user_analytics,
    invalidate_user_analytics,
    retake_user_test,
)
from services.ai_service import draft_test_chat


router = APIRouter(prefix="/api/v1/users", tags=["Users"])


class UpdateProfileRequest(BaseModel):
    password: Optional[str] = Field(None, min_length=6)
    old_password: Optional[str] = None
    username: Optional[str] = Field(None, min_length=3, max_length=30)
    first_name: Optional[str] = Field(None, min_length=1, max_length=30)
    last_name: Optional[str] = Field(None, min_length=1, max_length=30)
    overview: Optional[str] = Field(None, max_length=2000)
    skills: Optional[list[str]] = Field(None, max_length=100)

    model_config = ConfigDict(extra="forbid")

class CreateDraftTestRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    accepted_questions: list[dict] = Field(..., min_length=1)
    duration_minutes: int = Field(30, ge=1, le=300)
    pass_score: Optional[int] = Field(None, ge=0)

    model_config = ConfigDict(extra="forbid")

class ChatRequest(BaseModel):
    session_token: str = Field(..., min_length=1)
    user_prompt: str = Field(..., min_length=1)

    model_config = ConfigDict(extra="forbid")

class SubmitTestRequest(BaseModel):
    test_id: int = Field(..., ge=1)
    answers: dict[str, str] = Field(..., min_length=1)

    model_config = ConfigDict(extra="forbid")

class SaveDraftRequest(BaseModel):
    test_id: int = Field(..., ge=1)
    answers: dict[str, str] = Field(..., min_length=1)

    model_config = ConfigDict(extra="forbid")

class RetakeTestRequest(BaseModel):
    submission_id: uuid.UUID = Field(...)

    model_config = ConfigDict(extra="forbid")


class DownloadFileRequest(BaseModel):
    content: str = Field(..., min_length=1)
    type: Literal["docx", "pdf"] = Field(...)

    model_config = ConfigDict(extra="forbid")




@router.get("/profile")
async def view_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve the profile details of the currently authenticated user.
    """
    try:
        profile_data = await get_user_profile(db=db, user_id=current_user.user_id)
        return generate_response(
            succeeded=True,
            entity=profile_data,
            message="User profile retrieved successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while fetching user profile")
        return generate_route_error_response(route_label="Error fetching user profile", exc=e,
            fallback_message="Could not retrieve user profile.",
            allowed_details=["User profile not found"]
        )


@router.patch("/profile")
async def patch_profile(
    request: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Partially update the profile details of the currently authenticated user.
    """
    try:
        profile_data = await update_user_profile(
            db=db,
            user_id=current_user.user_id,
            password=request.password,
            old_password=request.old_password,
            username=request.username,
            first_name=request.first_name,
            last_name=request.last_name,
            overview=request.overview,
            skills=request.skills,
        )
        return generate_response(
            succeeded=True,
            entity=profile_data,
            message="User profile updated successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while updating user profile")
        return generate_route_error_response(route_label="Error updating user profile", exc=e,
            fallback_message="Could not update user profile.",
            allowed_details=["User profile not found", "Username already taken", "Invalid old password."]
        )

@router.post("/chat/session")
async def create_chat_session():
    """
    Generate a chat session token that the frontend can use as a session id.
    """
    token = str(uuid.uuid4())
    logger.info(f"Chat session generated")
    return generate_response(
        succeeded=True,
        entity={"session_token": token},
        message="Chat session created successfully"
    )


@router.post("/chat")
async def chat_stream(
    request: ChatRequest,
    current_user: User = Depends(get_current_user),
):
    """
    Stream a session-aware AI response for the authenticated user.
    """
    return StreamingResponse(
        draft_test_chat(
            session_token=request.session_token,
            user_prompt=request.user_prompt,
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/tests/create-from-ai-draft")
async def create_from_ai_draft(
    request: CreateDraftTestRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Create a test from an AI-generated draft accepted by the user.
    """
    try:
        created_test = await create_test_from_generated_draft(
            db=db,
            employer_id=current_user.user_id,
            title=request.title,
            accepted_questions=request.accepted_questions,
            duration_minutes=request.duration_minutes,
            pass_score=request.pass_score,
            creator_role=current_user.role,
        )
        await invalidate_user_analytics(current_user.email, current_user.user_id)
        return generate_response(
            succeeded=True,
            entity=created_test,
            message="Test created from AI draft successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while creating a test from AI draft")
        return generate_route_error_response(route_label="Error creating test from AI draft", exc=e,
            fallback_message="Could not create test from AI draft.",
            allowed_details=[
                "Cannot create a test with no accepted questions.",
                "No test was created"
            ]
        )


@router.get("/tests/{test_id}/questions")
async def fetch_user_test_questions(
    test_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve a user's own test with sanitized questions for taking it in the chat.
    """
    try:
        test_data = await get_user_test_questions(
            db=db,
            user_id=current_user.user_id,
            test_id=test_id,
        )
        test_data["draft_answers"] = await get_user_test_draft(
            user_id=current_user.user_id,
            test_id=test_id,
        )
        return generate_response(
            succeeded=True,
            entity=test_data,
            message="Test questions retrieved successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while fetching user test questions")
        return generate_route_error_response(route_label="Error fetching test questions", exc=e,
            fallback_message="Could not fetch test questions.",
            allowed_details=["Test not found", "Access denied: You are not the creator of this test"]
        )


@router.post("/tests/save-draft")
async def save_user_draft(
    request: SaveDraftRequest,
    current_user: User = Depends(get_current_user),
):
    """
    Save a user's in-progress answers for their own test.
    """
    try:
        await save_user_test_draft(
            user_id=current_user.user_id,
            test_id=request.test_id,
            answers=request.answers,
        )
        return generate_response(
            succeeded=True,
            entity=None,
            message="Draft saved successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while saving user draft")
        return generate_route_error_response(route_label="Error saving draft", exc=e,
            fallback_message="Could not save draft.",
            allowed_details=["Draft saving is unavailable right now"]
        )


@router.post("/tests/submit")
async def submit_user_test_route(
    request: SubmitTestRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Grade and record a user's own test submission without an assignment token.
    """
    try:
        submission = await submit_user_test(
            db=db,
            user_id=current_user.user_id,
            user_email=current_user.email,
            test_id=request.test_id,
            answers=request.answers,
        )
        await invalidate_user_analytics(current_user.email, current_user.user_id)
        return generate_response(
            succeeded=True,
            entity=submission,
            message="Test submitted successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while submitting user test")
        return generate_route_error_response(route_label="Error submitting test", exc=e,
            fallback_message="Could not submit test.",
            allowed_details=["Test not found", "Access denied: You are not the creator of this test"]
        )


@router.get("/submissions")
async def fetch_user_submissions(
    start: int = 0,
    limit: int = 10,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve a paginated list of the current user's submissions.
    """
    try:
        submissions = await get_user_submissions(
            db=db,
            user_id=current_user.user_id,
            user_email=current_user.email,
            start=start,
            limit=limit,
        )
        return generate_response(
            succeeded=True,
            entity=submissions,
            message="Submissions retrieved successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while fetching user submissions")
        return generate_route_error_response(route_label="Error fetching submissions", exc=e,
            fallback_message="Could not retrieve submissions.",
        )


@router.get("/analytics")
async def fetch_user_analytics(
    refresh: bool = False,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve aggregated analytics for the current user's submissions.
    """
    try:
        analytics = await get_user_analytics(
            db=db,
            user_email=current_user.email,
            user_id=current_user.user_id,
            refresh=refresh,
        )
        return generate_response(
            succeeded=True,
            entity=analytics,
            message="Analytics retrieved successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while fetching user analytics")
        return generate_route_error_response(route_label="Error fetching analytics", exc=e,
            fallback_message="Could not retrieve analytics.",
        )


@router.get("/public/{user_id}")
async def fetch_public_profile(
    user_id: uuid.UUID,
    refresh: bool = False,
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve a publicly shareable profile (basic info, overview, skills, analytics).

    No authentication is required; anyone with the link can view it.
    """
    try:
        public_profile = await get_public_user_profile(
            db=db,
            user_id=user_id,
            refresh=refresh,
        )
        return generate_response(
            succeeded=True,
            entity=public_profile,
            message="Public profile retrieved successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while fetching public profile")
        return generate_route_error_response(route_label="Error fetching public profile", exc=e,
            fallback_message="Could not retrieve public profile.",
            allowed_details=["User profile not found"]
        )


@router.get("/submissions/{submission_id}")
async def fetch_user_submission(
    submission_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve the full details of a single submission owned by the current user.
    """
    try:
        submission = await get_submission_by_id(
            db=db,
            submission_id=submission_id,
            user_email=current_user.email,
        )
        return generate_response(
            succeeded=True,
            entity=submission,
            message="Submission retrieved successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while fetching user submission")
        return generate_route_error_response(route_label="Error fetching submission", exc=e,
            fallback_message="Could not retrieve submission.",
            allowed_details=["Submission not found", "Access denied: You are not authorized to view this submission"]
        )


@router.post("/submissions/retake")
async def retake_user_submission(
    request: RetakeTestRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Start a retake of a test the user created themselves, from a past submission.
    """
    try:
        test_data = await retake_user_test(
            db=db,
            user_id=current_user.user_id,
            user_email=current_user.email,
            submission_id=request.submission_id,
        )
        await invalidate_user_analytics(current_user.email, current_user.user_id)
        return generate_response(
            succeeded=True,
            entity=test_data,
            message="Test is ready to be retaken"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while retaking user test")
        return generate_route_error_response(route_label="Error retaking test", exc=e,
            fallback_message="Could not retake test.",
            allowed_details=[
                "Submission not found",
                "This submission is tied to an assigned test and cannot be retaken",
                "You can only retake tests you created yourself"
            ]
        )


@router.post("/download")
async def download_file(
    request: DownloadFileRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
):
    """
    Convert markdown content to a DOCX or PDF report and return it as a download.
    """
    try:
        file_format = request.type.lower()
        output_path = await markdown_to_file(request.content, file_format)

        media_map = {
            "pdf": "application/pdf",
            "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }

        background_tasks.add_task(unlink_temp_file, output_path)
        file_name = os.path.basename(output_path)
        logger.info(f"Successfully generated file: {file_name}")

        return FileResponse(
            output_path,
            media_type=media_map[file_format],
            filename=file_name,
        )
    except Exception as e:
        logger.exception("An unexpected error occurred while converting file")
        return generate_route_error_response(route_label="Error converting file", exc=e,
            fallback_message="Could not convert file.",
        )
