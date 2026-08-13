import uuid
from typing import Literal, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel, Field, ConfigDict

from common.api_response import generate_response, generate_route_error_response
from common.logger import logger
from core.database import get_db
from core.auth import require_role, User
from services.employer_service import (
    create_question_template,
    update_question_template,
    delete_question_template,
    delete_question_category,
    rename_question_category,
)
from services.retrieve_service import (
    get_all_question_templates,
    get_question_template_by_id,
    get_template_filters,
)


class TemplatePayload(BaseModel):
    type: Literal["MCQ", "CODING", "ESSAY"]
    title: str = Field(..., min_length=1, max_length=255)
    category: str = Field(..., min_length=1, max_length=100)
    difficulty: str = Field(..., min_length=1, max_length=100)
    content: str = Field(..., min_length=10)
    correct_answer: str | None = Field(None, min_length=1)
    points: int = Field(..., ge=1)
    options: dict | None = None
    test_cases: dict | None = None

    model_config = ConfigDict(extra="forbid")

class RenameCategoryPayload(BaseModel):
    new_category: str = Field(..., min_length=1, max_length=100)

    model_config = ConfigDict(extra="forbid")


router = APIRouter(prefix="/api/v1/employer", tags=["Employer Question Bank"])


@router.post("/templates")
async def create_employer_question_template(
    request: TemplatePayload,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Create a reusable question template in the employer's question bank.
    """
    try:
        template = await create_question_template(
            db=db,
            employer_id=current_user.user_id,
            title=request.title,
            category=request.category,
            difficulty=request.difficulty,
            type=request.type,
            content=request.content,
            options=request.options,
            test_cases=request.test_cases,
            correct_answer=request.correct_answer,
            points=request.points,
        )
        return generate_response(
            entity={
                "id": str(template.id),
                "title": template.title,
                "category": template.category,
                "difficulty": template.difficulty,
                "type": template.type,
                "points": template.points,
            },
            message="Question template saved to bank successfully"
        )
    except Exception as e:
        logger.exception("An unexpected error occurred creating question template.")
        return generate_route_error_response(route_label="Error saving question template", exc=e,
            fallback_message="Could not save question template due to a server error.",
            allowed_details=["Category name cannot contain a '/' character"],
        )


@router.get("/templates")
async def fetch_employer_question_templates(
    category: Optional[str] = Query(None, description="Filter by category label"),
    difficulty: Optional[str] = Query(None, description="Filter by difficulty label"),
    search: Optional[str] = Query(None, description="Substring search against title or content"),
    start: int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100),
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieve a paginated list of question templates owned by the employer with optional filters.
    """
    try:
        data = await get_all_question_templates(
            db=db,
            employer_id=current_user.user_id,
            category=category,
            difficulty=difficulty,
            search=search,
            start=start,
            limit=limit,
        )
        return generate_response(entity=data, message="Question templates retrieved successfully")
    except Exception as e:
        logger.exception("An unexpected error occurred while fetching question templates.")
        return generate_route_error_response(route_label="Error retrieving question templates", exc=e,
            fallback_message="Could not retrieve question templates due to a server error.",
        )


@router.get("/templates/filters")
async def fetch_template_filters(
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieve the distinct categories and difficulties used by the employer's question templates.
    """
    try:
        data = await get_template_filters(db=db, employer_id=current_user.user_id)
        return generate_response(entity=data, message="Template filters retrieved successfully")
    except Exception as e:
        logger.exception("An unexpected error occurred while fetching template filters.")
        return generate_route_error_response(route_label="Error retrieving template filters", exc=e,
            fallback_message="Could not retrieve template filters due to a server error.",
        )


@router.get("/templates/{template_id}")
async def fetch_employer_question_template(
    template_id: uuid.UUID,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieve full details for a single question template owned by the employer.
    """
    try:
        template = await get_question_template_by_id(
            db=db,
            template_id=template_id,
            employer_id=current_user.user_id,
        )
        return generate_response(
            entity={
                "id": str(template.id),
                "title": template.title,
                "category": template.category,
                "difficulty": template.difficulty,
                "type": template.type,
                "content": template.content,
                "options": template.options,
                "test_cases": template.test_cases,
                "correct_answer": template.correct_answer,
                "points": template.points,
                "created_at": template.created_at,
            },
            message="Question template retrieved successfully"
        )
    except Exception as e:
        logger.exception("Cannot retrieve employer question template")
        return generate_route_error_response(route_label="Error retrieving question template", exc=e,
            fallback_message="Could not retrieve question template.",
            allowed_details=["Question template not found", "Access denied: You are not the owner of this question template"]
        )


@router.patch("/templates/{template_id}")
async def update_employer_question_template(
    template_id: uuid.UUID,
    request: TemplatePayload,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Update the editable fields of a question template owned by the employer.
    """
    try:
        template = await update_question_template(
            db=db,
            template_id=template_id,
            employer_id=current_user.user_id,
            title=request.title,
            category=request.category,
            difficulty=request.difficulty,
            type=request.type,
            content=request.content,
            options=request.options,
            test_cases=request.test_cases,
            correct_answer=request.correct_answer,
            points=request.points,
        )
        return generate_response(
            entity={
                "id": str(template.id),
                "title": template.title,
                "category": template.category,
                "difficulty": template.difficulty,
                "type": template.type,
                "points": template.points,
            },
            message="Question template updated successfully"
        )
    except Exception as e:
        logger.exception("Cannot update employer question template")
        return generate_route_error_response(route_label="Error updating question template", exc=e,
            fallback_message="Could not update question template.",
            allowed_details=[
                "Question template not found",
                "Access denied: You are not the owner of this question template",
                "Category name cannot contain a '/' character",
            ]
        )


@router.delete("/templates/{template_id}")
async def delete_employer_question_template(
    template_id: uuid.UUID,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Delete a single question template owned by the employer.
    """
    try:
        await delete_question_template(
            db=db,
            template_id=template_id,
            employer_id=current_user.user_id,
        )
        return generate_response(entity=None, message=f"Question template {template_id} deleted successfully")
    except Exception as e:
        logger.exception("Cannot delete employer question template")
        return generate_route_error_response(route_label="Error deleting question template", exc=e,
            fallback_message="Could not delete question template.",
            allowed_details=["Question template not found", "Access denied: You are not the owner of this question template"]
        )


@router.delete("/templates/categories/{category}")
async def delete_employer_question_category(
    category: str,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Delete an entire category and all question templates under it. 
    """
    try:
        deleted_count = await delete_question_category(
            db=db,
            employer_id=current_user.user_id,
            category=category,
        )
        return generate_response(
            entity={"category": category, "deleted_count": deleted_count},
            message=f"Category '{category}' and {deleted_count} template(s) under it deleted successfully"
        )
    except Exception as e:
        logger.exception("Cannot delete employer question category")
        return generate_route_error_response(route_label="Error deleting question category", exc=e,
            fallback_message="Could not delete question category.",
        )




@router.patch("/templates/categories/{category}")
async def rename_employer_question_category(
    category: str,
    request: RenameCategoryPayload,
    current_user: User = Depends(require_role(["EMPLOYER"])),
    db: AsyncSession = Depends(get_db),
):
    """
    Rename a category label across all of the employer's question templates.
    The template filters cache is rebuilt before the request finishes.
    """
    try:
        renamed_count = await rename_question_category(
            db=db,
            employer_id=current_user.user_id,
            old_category=category,
            new_category=request.new_category,
        )
        return generate_response(
            entity={"category": request.new_category, "renamed_count": renamed_count},
            message=f"Category '{category}' renamed to '{request.new_category}' ({renamed_count} template(s))"
        )
    except Exception as e:
        logger.exception("Cannot rename employer question category")
        return generate_route_error_response(route_label="Error renaming question category", exc=e,
            fallback_message="Could not rename question category.",
            allowed_details=[
                "New category name cannot be empty",
                "New category name must be different from the current name",
                "Category name cannot contain a '/' character",
                f"Category '{category}' not found",
            ]
        )
