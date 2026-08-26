import uuid
from fastapi import APIRouter, Depends, Query, status, BackgroundTasks, HTTPException, Response, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field, field_validator, ConfigDict
from typing import Literal, Optional
from datetime import datetime

from common.api_response import generate_response, generate_error_response, generate_route_error_response
from common.logger import logger
from core.database import get_db
from core.auth import require_role, User
from services.retrieve_service import get_test_by_id, get_submission_by_id, get_all_tests
from services.employer_service import (
    assign_test_to_candidate,
    get_test_submissions,
    export_submissions_to_csv,
    bulk_assign_candidates_from_csv,
    create_share_link,
    update_submission_scores,
    duplicate_test,
    delete_test,
    update_test_questions,
    update_test_metadata,
    share_test_with_employer,
)
from services.user_service import (
    create_test,
)
from services.ai_service import generate_test_draft


class QuestionPayload(BaseModel):
    type: Literal["MCQ", "CODING", "ESSAY"]
    content: str = Field(..., min_length=10)
    correct_answer: str | None = Field(None, min_length=1)
    points: int = Field(..., ge=1)
    options: dict | None = None
    test_cases: dict | None = None

    model_config = ConfigDict(extra="forbid")


class CreateTestRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=255)
    duration_minutes: int = Field(..., ge=1, le=300)
    pass_score: int | None = Field(None, ge=0)
    questions: list[QuestionPayload] = Field(..., min_length=1)

    model_config = ConfigDict(extra="forbid")


class GenerateTestDraftRequest(BaseModel):
    task: str = Field(..., min_length=3, max_length=2000)
    title: Optional[str] = Field(None, max_length=255)
    difficulty: Literal["easy", "medium", "hard"] = Field("medium")
    num_questions: int = Field(7, ge=1, le=30)
    duration_minutes: int = Field(30, ge=1, le=300)
    pass_score: int = Field(10, ge=0)
    types: list[str] = Field(default_factory=lambda: ["all"])

    @field_validator("types")
    @classmethod
    def validate_types(cls, v: list[str]) -> list[str]:
        valid_types = {"MCQ", "CODING", "ESSAY"}
        if "all" in v:
            if len(v) > 1:
                raise ValueError("'all' cannot be combined with other question types")
            return list(valid_types)
        invalid_items = set(v) - valid_types
        if invalid_items:
            raise ValueError(
                f"Invalid question types: {invalid_items}. Must be subset of"
                f" {valid_types} or ['all']"
            )

        return v

    model_config = ConfigDict(extra="forbid")


class UpdateQuestionsRequest(BaseModel):
    questions: list[QuestionPayload] = Field(..., min_length=1)

    model_config = ConfigDict(extra="forbid")

class AssignTestRequest(BaseModel):
    test_id: int
    candidate_email: str
    expires_in_hours: float = Field(48, gt=0, le=168)

    @field_validator("candidate_email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        email_clean = v.strip().lower()
        if not email_clean or "@" not in email_clean:
            raise ValueError("Invalid candidate email address")
        return email_clean

    model_config = ConfigDict(extra="forbid")

class UpdateTestMetadataRequest(BaseModel):
    title: str = Field(..., min_length=4, max_length=255)
    duration_minutes: int | None = Field(None, ge=1, le=300)
    pass_score: int | None = Field(None, ge=0)

    model_config = ConfigDict(extra="forbid")

class ShareWithEmployerRequest(BaseModel):
    test_id: int
    recipient_email: str

    @field_validator("recipient_email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        email_clean = v.strip().lower()
        if not email_clean or "@" not in email_clean:
            raise ValueError("Invalid recipient email address")
        return email_clean

    model_config = ConfigDict(extra="forbid")

class ShareLinkRequest(BaseModel):
    test_id: int
    expires_at: datetime
    password: Optional[str] = None

    model_config = ConfigDict(extra="forbid")
        
class UpdateSubmissionScoresRequest(BaseModel):
    scores: dict[str, int] = Field(..., min_length=1)

    model_config = ConfigDict(extra="forbid")
        
router = APIRouter(prefix="/api/v1/employer", tags=["Employer"])


@router.post("/tests/create")
async def create_candidate_test(
    request: CreateTestRequest,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Create a new technical test by employer.
    """
    try:
        test = await create_test(
            db=db,
            employer_id=current_user.user_id,
            title=request.title,
            duration_minutes=request.duration_minutes,
            pass_score=request.pass_score,
            questions_data=[q.model_dump() for q in request.questions]
        )
        return generate_response(
            entity={
                "id": test.id,
                "title": test.title,
                "duration_minutes": test.duration_minutes,
                "pass_score": test.pass_score,
            },
            message="Test created successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred creating test.")
        return generate_route_error_response(route_label="Error creating test", exc=e,
            fallback_message="Could not create test due to a server error.",
        )

@router.post("/tests/ai-draft")
async def generate_employer_test_draft(
    request: GenerateTestDraftRequest,
    current_user: User = Depends(require_role(["EMPLOYER"])),
):
    """
    Generate a test draft via AI for the employer.

    """
    try:
        task = request.task.strip()
        if request.title and request.title.strip():
            task = f"{task}\nTest title: {request.title.strip()}"
        draft = await generate_test_draft(
            task=task,
            difficulty=request.difficulty,
            num_questions=request.num_questions,
            duration_minutes=request.duration_minutes,
            pass_score=request.pass_score,
            question_types=request.types,
        )
        return generate_response(entity=draft, message="Test draft generated successfully")
    except Exception as e:
        logger.exception("Cannot generate test draft")
        return generate_route_error_response(route_label="Error generating test draft", exc=e,
            fallback_message="Could not generate test draft.",
            allowed_details=[
                "Could not generate a valid test draft",
                "AI provider returned no response. Please try again later."
            ]
        )


@router.post("/tests/{test_id}/duplicate")
async def duplicate_candidate_test(
    test_id: int,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Duplicate an existing test's metadata and questions.
    """
    try:
        new_test = await duplicate_test(
            db=db,
            test_id=test_id,
            _id=current_user.user_id
        )
        return generate_response(
            entity={
                "id": new_test.id,
                "title": new_test.title,
                "duration_minutes": new_test.duration_minutes,
                "pass_score": new_test.pass_score,
            },
            message="Test duplicated successfully"
        )
    except Exception as e:
        logger.exception("Cannot duplicate test")
        return generate_route_error_response(route_label="Error duplicating test", exc=e,
            fallback_message="Could not duplicate test.",
            allowed_details=["Test not found or you do not have permission to access it."]
        )



@router.patch("/tests/{test_id}/metadata")
async def update_metadata(
    test_id: int,
    request: UpdateTestMetadataRequest,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Update test title metadata.
    """
    try:
        test = await update_test_metadata(
            db=db,
            test_id=test_id,
            _id=current_user.user_id,
            title=request.title,
            duration_minutes=request.duration_minutes,
            pass_score=request.pass_score,
        )
        return generate_response(
            entity={
                "id": test.id,
                "title": test.title,
                "duration_minutes": test.duration_minutes,
                "pass_score": test.pass_score,
            },
            message="Test metadata updated successfully"
        )
    except Exception as e:
        logger.exception("Cannot update test metadata")
        return generate_route_error_response(route_label="Error updating test metadata", exc=e,
            fallback_message="Could not update test metadata.",
        )



@router.post("/tests/assign")
async def assign_test(
    request: AssignTestRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Assign a test to a candidate email and schedule email sending in the background.
    """
    try:
        token = await assign_test_to_candidate(
            db=db,
            test_id=request.test_id,
            employer_id=current_user.user_id,
            candidate_email=request.candidate_email,
            expires_in_hours=request.expires_in_hours,
            background_tasks=background_tasks,
        )

        return generate_response(
            entity={
                "token": token,
            },
            message="Test assigned successfully"
        )
    except Exception as e:
        logger.exception("Cannot assign test to candidate")
        return generate_route_error_response(route_label="Error assigning test", exc=e,
            fallback_message="Could not assign test.",
            allowed_details=["Test not found", "Access denied: You are not the creator of this test"]
        )


@router.get("/tests")
async def fetch_employer_tests(
    start: int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100),
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve a paginated lightweight list of tests created by the authenticated employer.
    """
    try:
        data = await get_all_tests(
            db=db,
            employer_id=current_user.user_id,
            start=start,
            limit=limit
        )
        return generate_response(entity=data, message="Employer tests retrieved successfully")
    except Exception as e:
        logger.exception("An unexpected error occurred while fetching employer tests.")
        return generate_route_error_response(route_label="Error retrieving employer tests", exc=e,
            fallback_message="Could not retrieve tests due to a server error.",
        )


@router.get("/tests/{test_id}")
async def fetch_test_for_employer(
    test_id: int,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve full details for a single test created by the employer.
    """
    try:
        test = await get_test_by_id(db=db, test_id=test_id, user_id=current_user.user_id)
        return generate_response(entity=test, message="Test retrieved successfully")
    except Exception as e:
        logger.exception("Cannot retrieve employer test")
        return generate_route_error_response(route_label="Error retrieving employer test", exc=e,
            fallback_message="Could not retrieve test.",
            allowed_details=["Test not found", "Access denied: You are not the creator of this test"]
        )


@router.get("/tests/{test_id}/submissions")
async def fetch_test_submissions_for_employer(
    test_id: int,
    start: int = Query(0, ge=0),
    limit: int = Query(10, ge=1, le=100),
    sort_by: Literal["time", "score"] = Query("time", description="Sort by field: 'time' or 'score'"),
    sort_order: Literal["desc", "asc"] = Query("desc", description="Sort order: 'asc' or 'desc'"),
    is_passed: Optional[bool] = Query(None, description="Filter by passed/failed"),
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve paginated submission records for a specific test owned by the employer.
    """
    try:
        submissions = await get_test_submissions(
            db=db,
            test_id=test_id,
            employer_id=current_user.user_id,
            start=start,
            limit=limit,
            sort_by=sort_by,
            sort_order=sort_order,
            is_passed=is_passed,
        )
        return generate_response(entity=submissions, message="Test submissions retrieved successfully")
    except Exception as e:
        logger.exception("Cannot retrieve test submissions")
        return generate_route_error_response(route_label="Error retrieving test submissions", exc=e,
            fallback_message="Could not retrieve submissions.",
            allowed_details=["Test not found", "Access denied: You are not the creator of this test"]
        )


@router.get("/submissions/{submission_id}")
async def fetch_submission_for_employer(
    submission_id: uuid.UUID,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve candidate submission details for a test created by the employer.
    """
    try:
        submission = await get_submission_by_id(
            db=db,
            submission_id=submission_id,
            employer_id=current_user.user_id
        )
        return generate_response(entity=submission, message="Submission retrieved successfully")
    except Exception as e:
        logger.exception("Cannot retrieve submission")
        return generate_route_error_response(route_label="Error retrieving submission", exc=e,
            fallback_message="Could not retrieve submission.",
            allowed_details=["Submission not found", "Access denied: You are not authorized to view this submission"]
        )



@router.patch("/submissions/{submission_id}/scores")
async def update_employer_submission_scores(
    submission_id: uuid.UUID,
    request: UpdateSubmissionScoresRequest,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Override awarded points for individual questions in a submission in one batch.
    """
    try:
        submission = await update_submission_scores(
            db=db,
            submission_id=submission_id,
            employer_id=current_user.user_id,
            scores=request.scores,
        )
        return generate_response(
            entity={
                "submission_id": str(submission.id),
                "score": submission.score,
                "is_passed": submission.is_passed,
                "submission_breakdown": submission.submission_breakdown,
            },
            message="Submission scores updated successfully"
        )
    except Exception as e:
        logger.exception("Cannot update submission scores")
        return generate_route_error_response(route_label="Error updating submission scores", exc=e,
            fallback_message="Could not update submission scores.",
            allowed_details=[
                "Score cannot be less than 0",
                "Score cannot exceed the question's total points",
            ]
        )



@router.patch("/tests/{test_id}/questions")
async def update_employer_test_questions(
    test_id: int,
    request: UpdateQuestionsRequest,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Overwrite all questions for an existing test
    """
    try:
        questions = await update_test_questions(
            db=db,
            test_id=test_id,
            _id=current_user.user_id,
            questions_data=[q.model_dump() for q in request.questions],
        )
        return generate_response(
            entity={"test_id": test_id, "count": len(questions)},
            message="Test questions updated successfully"
        )
    except Exception as e:
        logger.exception("Cannot update employer test questions")
        return generate_route_error_response(route_label="Error updating test questions", exc=e,
            fallback_message="Could not update questions.",
            allowed_details=["Test not found", "Access denied: You are not the creator of this test"]
        )


@router.delete("/tests/{test_id}")
async def delete_employer_test(
    test_id: int,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Delete a test.
    """
    try:
        await delete_test(db=db, test_id=test_id, _id=current_user.user_id)
        return generate_response(entity=None, message=f"Test {test_id} deleted successfully")

    except Exception as e:
        logger.exception("Cannot delete employer test")
        return generate_route_error_response(route_label="Error deleting test", exc=e,
            fallback_message="Could not delete test.",
            allowed_details=["Test not found", "Access denied: You are not the creator of this test"]
        )


@router.get("/tests/{test_id}/submissions/export")
async def export_submissions(
    test_id: int,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Export all submissions for a test owned by the employer as a downloadable CSV file.
    """
    try:
        csv_data, test_title = await export_submissions_to_csv(
            db=db,
            test_id=test_id,
            employer_id=current_user.user_id
        )
        
        
        timestamp = datetime.now().strftime("%d/%m/%Y, %H:%M:%S")
        filename = f"{test_title} submissions: {timestamp}.csv"

        return Response(
            content=csv_data,
            media_type="text/csv",
            headers={
                "Content-Disposition": f"attachment; filename={filename}",
                "Access-Control-Expose-Headers": "Content-Disposition"
            }
        )
    except Exception as e:
        logger.exception("Failed to export submissions")
        return generate_route_error_response(route_label="Error exporting submissions",exc=e,
            fallback_message="Could not export submissions.",
            allowed_details=["Test not found", "Access denied: You are not the creator of this test"]
        )


@router.post("/tests/{test_id}/assign/bulk")
async def bulk_assign_candidates(
    test_id: int,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Bulk assign candidate emails to a test from an uploaded CSV file (up to 2MB).
    """

    max_size = 2 * 1024 * 1024 # 2MB in bytes
    contents = await file.read(max_size + 1)
    if len(contents) > max_size:
        raise HTTPException(status_code=400, detail="File size exceeds 2MB limit")

    try:
        summary = await bulk_assign_candidates_from_csv(
            db=db,
            test_id=test_id,
            employer_id=current_user.user_id,
            csv_content=contents,
            background_tasks=background_tasks
        )
        return generate_response(
            entity=summary,
            message="Bulk assignment completed successfully"
        )
    except Exception as e:
        logger.exception("Failed to bulk assign candidates")
        return generate_route_error_response(route_label="Error bulk assigning candidates", exc=e,
            fallback_message="Could not bulk assign candidates.",
            allowed_details=["CSV must contain an 'email' column", "Test not found", "Access denied: You are not the creator of this test"]
        )


@router.post("/tests/share-with-employer")
async def share_test_to_employer(
    request: ShareWithEmployerRequest,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Share an entire test instance with another registered employer by email.
    """
    try:
        shared_test = await share_test_with_employer(
            db=db,
            test_id=request.test_id,
            employer_id=current_user.user_id,
            recipient_email=request.recipient_email,
        )
        return generate_response(
            entity={
                "id": shared_test.id,
                "title": shared_test.title,
                "duration_minutes": shared_test.duration_minutes,
                "pass_score": shared_test.pass_score,
            },
            message="Test shared with employer successfully"
        )
    except Exception as e:
        logger.exception("Cannot share test with employer")
        return generate_route_error_response(route_label="Error sharing test with employer", exc=e,
            fallback_message="Could not share test with employer.",
            allowed_details=[
                "Test not found or you do not have permission to access it.",
                "Recipient employer not found with this email.",
                "Recipient must be a registered employer account.",
                "You cannot share a test with yourself."
            ]
        )


@router.post("/tests/share-link")
async def generate_test_share_link(
    payload: ShareLinkRequest,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db)
):
    """
    Generate a signed stateless shareable link for test self-assignment.
    """
    try:
        await get_test_by_id(db=db, test_id=payload.test_id, user_id=current_user.user_id)

        link_data = create_share_link(
            test_id=payload.test_id,
            expires_at=payload.expires_at,
            password=payload.password
        )
        return generate_response(
            entity=link_data,
            message="Share link configurations created successfully"
        )
    except Exception as e:
        logger.exception("Failed to generate share link")
        return generate_route_error_response(route_label="Error generating share link", exc=e,
            fallback_message="Could not generate share link.",
            allowed_details=["Test not found", "Access denied: You are not the creator of this test"]
        )


