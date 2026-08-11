import uuid
import json
from typing import Any, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from sqlalchemy.orm import selectinload
from fastapi import HTTPException

from common.logger import logger
from common import shared
from services.utils import paginate_query
from models.test import Test
from models.submission import Submission
from models.assignment import TestAssignment
from models.question_bank import QuestionTemplate


async def get_test_by_id(
    db: AsyncSession,
    test_id: int,
    user_id: Optional[uuid.UUID] = None,
) -> Test:
    """
    Retrieve full details for a single test including its questions.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Primary key test ID.
        user_id (Optional[uuid.UUID]): Optional user ID (Employer or Candidate) to validate access.

    Returns:
        Test: Full Test model instance with questions loaded.

    Raises:
        KeyError: If test is not found.
        PermissionError: If user_id is provided and user is neither the creator nor an assigned candidate.
    """
    stmt = (
        select(Test)
        .where(Test.id == test_id)
        .where(Test.deleted.is_(False))
        .options(
            selectinload(Test.questions),
            selectinload(Test.assignments),
        )
    )
    result = await db.execute(stmt)
    test = result.scalar_one_or_none()

    if not test:
        raise HTTPException(status_code=404, detail="Test not found")

    if user_id is not None:
        if test.created_by_id != user_id:
            raise HTTPException(
                status_code=403,
                detail="Access denied: You are not the creator of this test"
            )

    logger.info(f"Test ID {test_id} retrieved successfully")
    return test


async def get_all_tests(
    db: AsyncSession,
    employer_id: Optional[uuid.UUID] = None,
    start: int = 0,
    limit: int = 30,
) -> dict[str, Any]:
    """
    Retrieve a paginated lightweight list of technical tests across the platform or filtered by employer.

    Args:
        db (AsyncSession): Database session.
        employer_id (Optional[uuid.UUID]): Optional employer ID to filter tests created by them.
        start (int, optional): Starting offset index. Defaults to 0.
        limit (int, optional): Maximum items to return. Defaults to 30.

    Returns:
        dict[str, Any]: Dictionary containing total_count and items summary.
    """
    stmt = select(Test).options(selectinload(Test.questions), selectinload(Test.assignments)).order_by(Test.created_at.desc())
    stmt = stmt.where(Test.deleted.is_(False))

    if employer_id is not None:
        stmt = stmt.where(Test.created_by_id == employer_id)

    paginated_res = await paginate_query(db, stmt, start=start, limit=limit)
    raw_tests: list[Test] = paginated_res["items"]

    summary_items = list(
        {
            "id": test.id,
            "title": test.title,
            "pass_score": test.pass_score,
            "duration_minutes": test.duration_minutes,
            "created_by_id": str(test.created_by_id),
            "question_count": len(test.questions),
            "in_progress_count": sum(1 for a in test.assignments if a.status in ["STARTED"]),
            "created_at": test.created_at,
        }
        for test in raw_tests
    )

    logger.info(f"Retrieved tests offset {start}, limit {limit} (Total: {paginated_res['total_count']})")

    return {
        "total_count": paginated_res["total_count"],
        "items": summary_items,
    }


async def get_all_submissions(
    db: AsyncSession,
    employer_id: Optional[uuid.UUID] = None,
    start: int = 0,
    limit: int = 10,
) -> dict[str, Any]:
    """
    Retrieve a paginated list of candidate submissions across the platform or filtered by employer.

    Args:
        db (AsyncSession): Database session.
        employer_id (Optional[uuid.UUID]): Optional employer ID to filter submissions for their tests.
        start (int, optional): Starting offset index. Defaults to 0.
        limit (int, optional): Maximum items to return. Defaults to 10.

    Returns:
        dict[str, Any]: Dictionary containing total_count and items summary.
    """
    stmt = (
        select(Submission)
        .join(Submission.assignment)
        .join(TestAssignment.test)
        .options(
            selectinload(Submission.assignment).selectinload(TestAssignment.test),
        )
        .order_by(Submission.submitted_at.desc())
    )

    if employer_id is not None:
        stmt = stmt.where(Test.created_by_id == employer_id)

    paginated_res = await paginate_query(db, stmt, start=start, limit=limit)
    raw_submissions: list[Submission] = paginated_res["items"]

    summary_items = list(
        {
            "submission_id": str(sub.id),
            "assignment_id": str(sub.assignment_id) if sub.assignment_id else None,
            "test_id": sub.assignment.test_id if sub.assignment is not None else None,
            "candidate_email": sub.candidate_email,
            "score": sub.score,
            "is_passed": sub.is_passed,
            "submitted_at": sub.submitted_at,
        }
        for sub in raw_submissions
    )

    logger.info(f"Retrieved submissions offset {start}, limit {limit} (Total: {paginated_res['total_count']})")

    return {
        "total_count": paginated_res["total_count"],
        "items": summary_items,
    }


async def get_submission_by_id(
    db: AsyncSession,
    submission_id: uuid.UUID,
    employer_id: Optional[uuid.UUID] = None,
    user_email: Optional[str] = None,
) -> Submission:
    """
    Retrieve full details and answers for a single submission.

    Args:
        db (AsyncSession): Database session.
        submission_id (uuid.UUID): Primary key submission ID.
        employer_id (Optional[uuid.UUID]): Employers User ID for ownership validation 
        user_email (Optional[str]): Email for ownership validation (the submitting user).

    Returns:
        Submission: Full Submission model instance including test and assignment details.

    Raises:
        HTTPException: If submission is not found.
        HTTPException: If user_id/user_email are provided and match neither the test creator nor the submitting candidate.
    """
    stmt = (
        select(Submission)
        .where(Submission.id == submission_id)
        .options(
            selectinload(Submission.test).selectinload(Test.questions),
            selectinload(Submission.assignment)
            .selectinload(TestAssignment.test)
            .selectinload(Test.questions),
        )
    )
    result = await db.execute(stmt)
    submission = result.scalar_one_or_none()

    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")

    if employer_id is not None or user_email is not None:
        test = submission.test
        is_employer = test is not None and test.created_by_id == employer_id
        is_submitter = user_email is not None and submission.candidate_email == user_email
        if not any([is_employer, is_submitter]):
            raise HTTPException(
                status_code=403,
                detail="Access denied: You are not authorized to view this submission"
            )

    logger.info(f"Submission {submission_id} retrieved successfully")
    return submission


async def get_question_template_by_id(
    db: AsyncSession,
    template_id: uuid.UUID,
    employer_id: uuid.UUID,
) -> QuestionTemplate:
    """
    Retrieve a single question template owned by an employer.

    Args:
        db (AsyncSession): Database session.
        template_id (uuid.UUID): Primary key template ID.
        employer_id (uuid.UUID): Employer User ID.

    Returns:
        QuestionTemplate: Full QuestionTemplate model instance.

    Raises:
        HTTPException: If the template is not found or not owned by the employer.
    """
    stmt = select(QuestionTemplate).where(QuestionTemplate.id == template_id)
    result = await db.execute(stmt)
    template = result.scalar_one_or_none()

    if not template:
        raise HTTPException(status_code=404, detail="Question template not found")

    if template.created_by_id != employer_id:
        raise HTTPException(
            status_code=403,
            detail="Access denied: You are not the owner of this question template"
        )

    logger.info(f"Question template ID {template_id} retrieved successfully")
    return template


async def get_all_question_templates(
    db: AsyncSession,
    employer_id: uuid.UUID,
    category: Optional[str] = None,
    difficulty: Optional[str] = None,
    search: Optional[str] = None,
    start: int = 0,
    limit: int = 30,
) -> dict[str, Any]:
    """
    Retrieve a paginated list of question templates for an employer with optional filters.

    Args:
        db (AsyncSession): Database session.
        employer_id (uuid.UUID): Employer User ID.
        category (Optional[str]): Filter by category label.
        difficulty (Optional[str]): Filter by difficulty label.
        search (Optional[str]): Substring search against title or content.
        start (int, optional): Starting offset index. Defaults to 0.
        limit (int, optional): Maximum items to return. Defaults to 30.

    Returns:
        dict[str, Any]: Dictionary containing total_count and items summary.
    """
    stmt = (
        select(QuestionTemplate)
        .where(QuestionTemplate.created_by_id == employer_id)
        .order_by(QuestionTemplate.created_at.desc())
    )

    if category:
        stmt = stmt.where(QuestionTemplate.category == category)

    if difficulty:
        stmt = stmt.where(QuestionTemplate.difficulty == difficulty)

    if search:
        pattern = f"%{search}%"
        stmt = stmt.where(
            or_(
                QuestionTemplate.title.ilike(pattern),
                QuestionTemplate.content.ilike(pattern),
            )
        )

    paginated_res = await paginate_query(db, stmt, start=start, limit=limit)
    raw_templates: list[QuestionTemplate] = paginated_res["items"]

    summary_items = [
        {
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
        }
        for template in raw_templates
    ]

    logger.info(f"Retrieved question templates offset {start}, limit {limit} (Total: {paginated_res['total_count']})")

    return {
        "total_count": paginated_res["total_count"],
        "items": summary_items,
    }


async def get_template_filters(
    db: AsyncSession,
    employer_id: uuid.UUID,
) -> dict[str, list[str]]:
    """
    Retrieve the distinct categories and difficulties used by an employer's templates.

    Args:
        db (AsyncSession): Database session.
        employer_id (uuid.UUID): Employer User ID.

    Returns:
        dict[str, list[str]]: Dictionary with 'categories' and 'difficulties' lists.
    """
    cache_key = f"template_filters:{employer_id}"
    if shared.redis_client:
        cached = await shared.redis_client.get(cache_key)
        if cached:
            logger.info(f"Template filters served from cache for Employer {employer_id}")
            return json.loads(cached)

    categories_stmt = (
        select(QuestionTemplate.category)
        .where(QuestionTemplate.created_by_id == employer_id)
        .distinct()
        .order_by(QuestionTemplate.category)
    )
    difficulties_stmt = (
        select(QuestionTemplate.difficulty)
        .where(QuestionTemplate.created_by_id == employer_id)
        .distinct()
        .order_by(QuestionTemplate.difficulty)
    )

    categories = (await db.execute(categories_stmt)).scalars().all()
    difficulties = (await db.execute(difficulties_stmt)).scalars().all()

    filters = {
        "categories": list(categories),
        "difficulties": list(difficulties),
    }

    if shared.redis_client:
        await shared.redis_client.set(cache_key, json.dumps(filters))

    logger.info(f"Retrieved template filters for Employer {employer_id}")
    return filters


async def recreate_template_filters_cache(
    db: AsyncSession,
    employer_id: uuid.UUID,
):
    """
    Invalidate and immediately rebuild the template filters cache for an employer.

    Args:
        db (AsyncSession): Database session.
        employer_id (uuid.UUID): Employer User ID.

    Raises:
        Exception: Re-raises any database error so callers surface it instead of swallowing it.
    """
    if shared.redis_client:
        await shared.redis_client.delete(f"template_filters:{employer_id}")

    await get_template_filters(db, employer_id)
    logger.info(f"Recreated template filters cache for Employer {employer_id}")
    return 

