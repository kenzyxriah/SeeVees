import secrets
import re
import uuid
import io
import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from common.logger import logger
from common.crypto import Crypto
from common import shared
from core.config import BASE_URL
from services.utils import paginate_query, compute_signature
from models.test import Test
from models.question import Question
from models.question_bank import QuestionTemplate
from models.assignment import TestAssignment, AssignmentStatusEnum
from models.submission import Submission
from models.user import User, RoleEnum
from services.retrieve_service import (get_test_by_id, get_question_template_by_id,
                                       get_submission_by_id,
                                       recreate_template_filters_cache)
import pandas as pd
from fastapi import BackgroundTasks
from services.email_service import send_email



async def assign_test_to_candidate(
    db: AsyncSession,
    test_id: int,
    employer_id: uuid.UUID,
    candidate_email: str,
    background_tasks: BackgroundTasks,
    expires_in_hours: float = 48,
) -> tuple[TestAssignment, str]:
    """
    Assign a test to a candidate email and schedule the invitation email.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID.
        employer_id (uuid.UUID): Employer User ID.
        candidate_email (str): Candidate email address.
        background_tasks (BackgroundTasks): FastAPI BackgroundTasks used to send the invitation email.
        expires_in_hours (int, optional): Expiration hours. Defaults to 48.

    Returns:
        tuple[TestAssignment, str]: Created TestAssignment instance and Test Title.
    """
    test = await get_test_by_id(db, test_id, employer_id)
    redis_key = f"active_assignment:{test_id}:{candidate_email}"
    if shared.redis_client:
        active = await shared.redis_client.get(redis_key)
        if active:
            stmt = select(TestAssignment).where(TestAssignment.unique_token == active)
            result = await db.execute(stmt)
            existing_assignment = result.scalars().first()
            if existing_assignment:
                logger.info(f"Re-returned existing active assignment from Redis token for candidate {candidate_email} and test {test.title}")
                return existing_assignment, test.title

    token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=expires_in_hours)

    assignment = TestAssignment(
        test_id=test.id,
        candidate_email=candidate_email,
        unique_token=token,
        status=AssignmentStatusEnum.PENDING,
        expires_at=expires_at,
    )

    db.add(assignment)
    await db.flush()
    await db.refresh(assignment)

    ttl = max(1, int(expires_in_hours * 3600))
    await shared.redis_client.setex(redis_key, ttl, token)

    access_link = f"{BASE_URL}/assessment/take?token={token}"
    background_tasks.add_task(
        send_email,
        recipients={
            "candidate_email": candidate_email,
            "access_link": access_link,
            "expires_at": expires_at,
        },
        test_title=test.title,
    )

    logger.info(f"Candidate {candidate_email} has been assigned the technical test: {test.title}")
    return assignment, test.title



async def get_test_submissions(
    db: AsyncSession,
    test_id: int,
    employer_id: uuid.UUID,
    start: int = 0,
    limit: int = 10,
    sort_by: str = "time",
    sort_order: str = "desc",
    is_passed: Optional[bool] = None,
) -> dict[str, Any]:
    """
    Retrieve a paginated list of submissions for a test owned by an employer.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID.
        employer_id (uuid.UUID): Employer User ID.
        start (int, optional): Starting offset index. Defaults to 0.
        limit (int, optional): Maximum items to return. Defaults to 10.
        sort_by (str, optional): Property to sort by ('time', 'score'). Defaults to 'time'.
        sort_order (str, optional): Order of sorting ('asc', 'desc'). Defaults to 'desc'.
        is_passed (Optional[bool], optional): Filter for pass/fail. Defaults to None.

    Returns:
        dict[str, Any]: Dictionary containing total_count and items summary.
    """
    test = await get_test_by_id(db, test_id, employer_id)

    stmt = (
        select(Submission)
        .join(TestAssignment)
        .where(TestAssignment.test_id == test.id)
        .options(selectinload(Submission.assignment))
    )

    if is_passed is not None:
        stmt = stmt.where(Submission.is_passed == is_passed)

    sort_mapping = {
        "score": Submission.score,
        "time": Submission.submitted_at,
    }
    order_col = sort_mapping.get(sort_by, Submission.submitted_at)

    if sort_order == "asc":
        stmt = stmt.order_by(order_col.asc())
    else:
        stmt = stmt.order_by(order_col.desc())

    paginated_res = await paginate_query(db, stmt, start=start, limit=limit)
    raw_submissions: list[Submission] = paginated_res["items"]

    summary_items = []
    for sub in raw_submissions:
        summary_items.append({
            "submission_id": str(sub.id),
            "candidate_email": sub.candidate_email,
            "score": sub.score,
            "is_passed": sub.is_passed,
            "submitted_at": sub.submitted_at,
        })

    logger.info(f"Retrieved submissions for Test ID {test_id} offset {start}, limit {limit} (Total: {paginated_res['total_count']})")
    return {
        "total_count": paginated_res["total_count"],
        "items": summary_items
    }


async def update_submission_scores(
    db: AsyncSession,
    submission_id: uuid.UUID,
    employer_id: uuid.UUID,
    scores: dict[str, int],
) -> Submission:
    """
    Override the awarded points for individual questions in a submission, in one batch.

    All score changes are applied together in a single database update

    Args:
        db (AsyncSession): Database session.
        submission_id (uuid.UUID): Primary key submission ID.
        employer_id (uuid.UUID): Employer User ID (must own the test).
        scores (dict[str, int]): Mapping of question_id (string) to the new points earned.

    Returns:
        Submission: Updated Submission instance.

    Raises:
        HTTPException: 400 if a score is below 0 or above that question's total points.
            Question ids not present in the submission are skipped.
    """
    submission = await get_submission_by_id(db, submission_id, employer_id=employer_id)

    breakdown = dict(submission.submission_breakdown or {})

    for q_id, new_points in scores.items():
        if new_points < 0:
            raise HTTPException(
                status_code=400,
                detail="Score cannot be less than 0"
            )

        entry = breakdown.get(q_id)
        if not entry: continue
        points_possible = entry.get("points_possible", 0)

        if new_points > points_possible:
            raise HTTPException(
                status_code=400,
                detail="Score cannot exceed the question's total points"
            )

        entry = dict(entry)
        entry["points_earned"] = new_points
        entry["is_correct"] = new_points >= points_possible
        entry["manually_adjusted"] = True
        breakdown[q_id] = entry

    submission.submission_breakdown = breakdown
    submission.score = sum(entry["points_earned"] for entry in breakdown.values())

    pass_score = submission.assignment.test.pass_score
    submission.is_passed = (submission.score >= pass_score) if pass_score is not None else True

    db.add(submission)
    await db.flush()
    await db.refresh(submission)
    logger.info(f"Submission {submission_id} scores updated by Employer {employer_id} ({len(scores)} question(s))")
    return submission


async def export_submissions_to_csv(
    db: AsyncSession,
    test_id: int,
    employer_id: uuid.UUID,
) -> tuple[str, str]:
    """
    Export all candidate submissions for a test owned by an employer to a CSV string.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID.
        employer_id (uuid.UUID): Employer User ID.

    Returns:
        tuple[str, str]: CSV content string and test title.
    """
    test = await get_test_by_id(db, test_id, employer_id)

    stmt = (
        select(Submission)
        .join(Submission.assignment)
        .where(TestAssignment.test_id == test_id)
        .order_by(Submission.submitted_at.desc())
    )
    result = await db.execute(stmt)
    submissions = result.scalars().all()

    columns = ["Submission ID", "Assignment ID", "Candidate Email", "Score", "Passed", "Submitted At"]

    data = [
        {
            col: (
                str(sub.id) if col == "Submission ID" else
                (str(sub.assignment_id) if sub.assignment_id else "") if col == "Assignment ID" else
                sub.candidate_email if col == "Candidate Email" else
                sub.score if col == "Score" else
                sub.is_passed if col == "Passed" else
                (sub.submitted_at.strftime("%d/%m/%Y, %H:%M:%S") if sub.submitted_at else "")
            )
            for col in columns
        }
        for sub in submissions
    ]

    df = pd.DataFrame(data, columns=columns)
    return df.to_csv(index=False), test.title


async def bulk_assign_candidates_from_csv(
    db: AsyncSession,
    test_id: int,
    employer_id: uuid.UUID,
    csv_content: bytes,
    background_tasks: BackgroundTasks,
    expires_in_hours: float = 48,
) -> dict[str, Any]:
    """
    Bulk assign candidates to a test from an uploaded CSV file containing email addresses.

    Emails are filtered against a basic regex pattern before assignment 

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID.
        employer_id (uuid.UUID): Employer User ID.
        csv_content (bytes): Uploaded CSV file content bytes.
        background_tasks (BackgroundTasks): FastAPI BackgroundTasks to schedule email invites.
        expires_in_hours (float, optional): Expiration hours. Defaults to 48.

    Returns:
        dict[str, Any]: Summary dictionary containing total_uploaded and successfully_assigned.
    """
    test = await get_test_by_id(db, test_id, employer_id)
    df = pd.read_csv(io.BytesIO(csv_content))


    columns_map = {col.lower().strip(): col for col in df.columns}
    if "email" not in columns_map:
        raise HTTPException(status_code=400, detail="CSV must contain an 'email' column")

    email_col = columns_map["email"]
    
    emails_series = df[email_col].dropna().astype(str).str.strip()
    unique_emails = list(set(emails_series.tolist()))
    unique_emails = [email for email in unique_emails if email]

    email_pattern = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
    valid_emails = [email for email in unique_emails if email_pattern.match(email)]

    redis_keys = [f"active_assignment:{test_id}:{email}" for email in valid_emails]
    active_tokens = []
    if redis_keys:
        active_tokens = await shared.redis_client.mget(redis_keys)
    else:
        active_tokens = [None] * len(valid_emails)

    total_uploaded = len(valid_emails)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=expires_in_hours)

    async def process_candidate(candidate_email: str, active_token: Optional[str]) -> Optional[dict[str, Any]]:
        if active_token:
            existing_link = f"{BASE_URL}/assessment/take?token={active_token}"
            already_sent = await shared.redis_client.get(f"sent_email:{candidate_email}:{existing_link}")
            if already_sent:
                logger.info(f"Skipping already-emailed candidate {candidate_email}")
                return None
            access_link = existing_link
        else:
            token = secrets.token_urlsafe(32)

            assignment = TestAssignment(
                test_id=test.id,
                candidate_email=candidate_email,
                unique_token=token,
                status=AssignmentStatusEnum.PENDING,
                expires_at=expires_at,
            )

            db.add(assignment)

            redis_key = f"active_assignment:{test_id}:{candidate_email}"
            ttl = max(1, int(expires_in_hours * 3600))
            await shared.redis_client.setex(redis_key, ttl, token)

            access_link = f"{BASE_URL}/assessment/take?token={token}"

        return {
            "candidate_email": candidate_email,
            "access_link": access_link,
            "expires_at": expires_at,
        }

    tasks = [
        process_candidate(email, active_token)
        for email, active_token in zip(valid_emails, active_tokens)
    ]
    
    results = await asyncio.gather(*tasks)
    recipients = [r for r in results if r is not None]
    successfully_assigned = len(recipients)

    if recipients:
        background_tasks.add_task(
            send_email,
            recipients=recipients,
            test_title=test.title,
            batch=True,
        )

    if successfully_assigned > 0:
        await db.flush()
        logger.info(f"Bulk assigned {successfully_assigned} candidates to test: {test.title}")

    return {
        "total_uploaded": total_uploaded,
        "successfully_assigned": successfully_assigned,
    }


def create_share_link(test_id: int, expires_at: datetime, password: Optional[str]) -> dict[str, Any]:
    """
    Generate a signed shareable test registration configuration.

    Args:
        test_id (int): ID of the test.
        expires_at (datetime): Expiration date and time of the link.
        password (Optional[str]): Optional password to protect the link.

    Returns:
        dict[str, Any]: Share link configuration dictionary.
    """
    pwd_hash = Crypto.hash_password(password) if password else ""
    expires_at_str = expires_at.isoformat()
    signature = compute_signature(test_id, expires_at_str, pwd_hash)

    return {
        "expires_at": expires_at_str,
        "password_required": bool(password),
        "pwd_hash": pwd_hash,
        "signature": signature
    }


async def duplicate_test(
    db: AsyncSession,
    test_id: int,
    _id: uuid.UUID,
) -> Test:
    """
    Duplicate a test owned by a creator, copying its metadata and questions.
    """
    stmt = (
        select(Test)
        .where(Test.id == test_id, Test.created_by_id == _id)
        .options(selectinload(Test.questions))
    )
    res = await db.execute(stmt)
    original = res.scalar_one_or_none()
    if not original:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Test not found or you do not have permission to access it."
        )

    duplicated = Test(
        created_by_id=_id,
        title=f"{original.title} (Copy)",
        pass_score=original.pass_score,
        duration_minutes=original.duration_minutes,
    )
    db.add(duplicated)
    await db.flush()

    for q in original.questions:
        question = Question(
            test_id=duplicated.id,
            type=q.type,
            content=q.content,
            options=q.options,
            test_cases=q.test_cases,
            correct_answer=q.correct_answer,
            points=q.points,
        )
        db.add(question)

    await db.flush()
    await db.refresh(duplicated)
    logger.info(f"Test duplicated successfully: ID {test_id} -> ID {duplicated.id} by Employer {_id}")
    return duplicated


async def delete_test(db: AsyncSession, test_id: int, _id: uuid.UUID) -> bool:
    """
    Delete a test owned by an employer.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID to delete.
        _id (uuid.UUID): Creator User ID.

    Returns:
        bool: True on success.
    """
    async with db.begin():
        test = await get_test_by_id(db, test_id, _id)

        if test.deleted:
            logger.info(f"Test ID {test_id} was already deleted by Creator {_id}")
            return True

        test.deleted = True

        stmt = select(TestAssignment).where(TestAssignment.test_id == test.id)
        result = await db.execute(stmt)
        assignments = result.scalars().all()

        for assignment in assignments:
            if shared.redis_client:
                try:
                    await shared.redis_client.delete(f"active_assignment:{test.id}:{assignment.candidate_email}")
                except Exception:
                    logger.exception(f"Failed to clear redis assignment cache for assignment {assignment.id}")

            await db.delete(assignment)

    logger.info(f"Test ID {test_id} deactivated by Creator {_id}")
    return True


async def update_test_questions(
    db: AsyncSession,
    test_id: int,
    _id: uuid.UUID,
    questions_data: list[dict[str, Any]],
) -> list[Question]:
    """
    Update/overwrite all questions for a test, delegating checks to the database constraints.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Target test ID.
        _id (uuid.UUID): Creator User ID.
        questions_data (list[dict]): Question payload dicts.

    Returns:
        list[Question]: The updated Question instances.
    """
    test = await get_test_by_id(db, test_id, _id)

    new_questions = []
    for q in questions_data:
        question = Question(
            test_id=test.id,
            type=q["type"],
            content=q["content"],
            options=q.get("options"),
            test_cases=q.get("test_cases"),
            correct_answer=q.get("correct_answer"),
            points=q["points"],
        )
        new_questions.append(question)

    test.questions = new_questions
    db.add(test)
    await db.flush()

    logger.info(f"Updated questions for Test ID {test_id}. New count: {len(new_questions)}")
    return new_questions


async def update_test_metadata(
    db: AsyncSession,
    test_id: int,
    _id: uuid.UUID,
    title: str,
    duration_minutes: int | None = None,
    pass_score: int | None = None,
) -> Test:
    """
    Update test metadata.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID.
        _id (uuid.UUID): Creator User ID.
        title (str): New test title.
        duration_minutes (Optional[int]): New test duration in minutes. Kept unchanged if None.
        pass_score (Optional[int]): New passing score. Kept unchanged if None.

    Returns:
        Test: Updated test.
    """
    test = await get_test_by_id(db, test_id, _id)
    test.title = title
    if duration_minutes is not None:
        test.duration_minutes = duration_minutes
    if pass_score is not None:
        test.pass_score = pass_score
    db.add(test)
    await db.flush()
    await db.refresh(test)
    logger.info(f"Updated metadata for Test ID {test_id}: title='{title}', duration={test.duration_minutes}, pass_score={test.pass_score}")
    return test


async def clear_template_filters_cache(employer_id: uuid.UUID) -> None:
    """
    Invalidate the cached template filters for an employer in Redis.

    Args:
        employer_id (uuid.UUID): Employer User ID.
    """
    if shared.redis_client:
        logger.info(f"Clearing template cache for {employer_id}")
        await shared.redis_client.delete(f"template_filters:{employer_id}")


def validate_category_name(category: str) -> None:
    """
    Reject category labels that would break URL path routing.

    Raises:
        HTTPException: 400 if the label contains a '/' character.
    """
    if "/" in category: 
        raise HTTPException(status_code=400, detail="Category name cannot contain a '/' character")


async def create_question_template(
    db: AsyncSession,
    employer_id: uuid.UUID,
    title: str,
    category: str,
    difficulty: str,
    type: str,
    content: str,
    correct_answer: Optional[str],
    points: int,
    options: Optional[dict[str, Any]] = None,
    test_cases: Optional[dict[str, Any]] = None,
) -> QuestionTemplate:
    """
    Create a reusable question template in the employer's question bank.

    Args:
        db (AsyncSession): Database session.
        employer_id (uuid.UUID): Employer User ID.
        title (str): Template title.
        category (str): User-defined category label.
        difficulty (str): User-defined difficulty label.
        type (str): Question type ('MCQ', 'CODING', 'ESSAY').
        content (str): Question content.
        correct_answer (Optional[str]): Expected answer. None for essays.
        points (int): Points the question is worth.
        options (Optional[dict]): MCQ options keyed by letter.
        test_cases (Optional[dict]): Coding test cases.

    Returns:
        QuestionTemplate: Created QuestionTemplate instance.
    """
    validate_category_name(category)

    template = QuestionTemplate(
        created_by_id=employer_id,
        title=title,
        category=category,
        difficulty=difficulty,
        type=type,
        content=content,
        options=options,
        test_cases=test_cases,
        correct_answer=correct_answer,
        points=points,
    )

    db.add(template)
    await db.flush()
    await db.refresh(template)
    await clear_template_filters_cache(employer_id)
    logger.info(f"Question template created: ID {template.id}, Title: '{title}' by Employer {employer_id}")
    return template


async def update_question_template(
    db: AsyncSession,
    template_id: uuid.UUID,
    employer_id: uuid.UUID,
    title: str,
    category: str,
    difficulty: str,
    content: str,
    correct_answer: Optional[str],
    points: int,
    type: Optional[str] = None,
    options: Optional[dict[str, Any]] = None,
    test_cases: Optional[dict[str, Any]] = None,
) -> QuestionTemplate:
    """
    Update the editable fields of a question template owned by an employer.

    Args:
        db (AsyncSession): Database session.
        template_id (uuid.UUID): Primary key template ID.
        employer_id (uuid.UUID): Employer User ID.
        title (str): New template title.
        category (str): New category label.
        difficulty (str): New difficulty label.
        content (str): New question content.
        correct_answer (Optional[str]): New expected answer. None for essays.
        points (int): New points value.
        type (Optional[str]): Question type ('MCQ', 'CODING', 'ESSAY').
        options (Optional[dict]): MCQ options keyed by letter.
        test_cases (Optional[dict]): Coding test cases.

    Returns:
        QuestionTemplate: Updated QuestionTemplate instance.
    """
    template = await get_question_template_by_id(db, template_id, employer_id)

    validate_category_name(category)

    template.title = title
    template.category = category
    template.difficulty = difficulty
    template.content = content
    template.correct_answer = correct_answer
    template.points = points
    if type is not None:
        template.type = type
    if options is not None:
        template.options = options
    if test_cases is not None:
        template.test_cases = test_cases

    db.add(template)
    await db.flush()
    await db.refresh(template)
    await clear_template_filters_cache(employer_id)
    logger.info(f"Updated question template ID {template_id}: title='{title}'")
    return template


async def delete_question_template(
    db: AsyncSession,
    template_id: uuid.UUID,
    employer_id: uuid.UUID,
) -> bool:
    """
    Delete a single question template owned by an employer.

    Args:
        db (AsyncSession): Database session.
        template_id (uuid.UUID): Primary key template ID.
        employer_id (uuid.UUID): Employer User ID.

    Returns:
        bool: True on success.
    """
    template = await get_question_template_by_id(db, template_id, employer_id)
    await db.delete(template)
    await db.flush()
    await clear_template_filters_cache(employer_id)
    logger.info(f"Question template ID {template_id} deleted by Employer {employer_id}")
    return True


async def delete_question_category(
    db: AsyncSession,
    employer_id: uuid.UUID,
    category: str,
) -> int:
    """
    Delete an entire category along with all question templates under it.

    Args:
        db (AsyncSession): Database session.
        employer_id (uuid.UUID): Employer User ID.
        category (str): Category label to delete.

    Returns:
        int: Number of deleted question templates.
    """
    stmt = select(QuestionTemplate).where(
        QuestionTemplate.created_by_id == employer_id,
        QuestionTemplate.category == category,
    )
    result = await db.execute(stmt)
    templates = result.scalars().all()

    for template in templates:
        await db.delete(template)

    await db.flush()
    await clear_template_filters_cache(employer_id)
    logger.info(f"Category '{category}' deleted for Employer {employer_id} ({len(templates)} templates)")
    return len(templates)


async def rename_question_category(
    db: AsyncSession,
    employer_id: uuid.UUID,
    old_category: str,
    new_category: str,
) -> int:
    """
    Rename a category label across all of an employer's question templates.

    Unlike deletion (which is idempotent and silently succeeds when the
    category is missing), this operation raises an exception when the source
    category does not exist and propagates any database error so the caller
    can surface it to the UI.

    Args:
        db (AsyncSession): Database session.
        employer_id (uuid.UUID): Employer User ID.
        old_category (str): Current category label to rename.
        new_category (str): New category label.

    Returns:
        int: Number of question templates relabeled.

    Raises:
        HTTPException: 400 if the new category is empty or identical to the old one.
        HTTPException: 404 if the employer has no templates under the source category.
    """
    new_category = new_category.strip()
    if not new_category:
        raise HTTPException(status_code=400, detail="New category name cannot be empty")

    if new_category == old_category:
        raise HTTPException(status_code=400, detail="New category name must be different from the current name")

    _validate_category_name(new_category)

    count_stmt = select(QuestionTemplate).where(
        QuestionTemplate.created_by_id == employer_id,
        QuestionTemplate.category == old_category,
    )
    templates = (await db.execute(count_stmt)).scalars().all()

    if not templates:
        raise HTTPException(
            status_code=404,
            detail=f"Category '{old_category}' not found"
        )

    for template in templates:
        template.category = new_category
        db.add(template)

    await db.flush()
    await recreate_template_filters_cache(db, employer_id)
    logger.info(f"Category '{old_category}' renamed to '{new_category}' for Employer {employer_id} ({len(templates)} templates)")
    return len(templates)


async def share_test_with_employer(
    db: AsyncSession,
    test_id: int,
    employer_id: uuid.UUID,
    recipient_email: str,
) -> Test:
    """
    Share an entire test with another registered employer by email.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID to share.
        employer_id (uuid.UUID): Sender employer User ID.
        recipient_email (str): Recipient employer email address.

    Returns:
        Test: Newly created Test instance owned by the recipient employer.

    Raises:
        HTTPException: 404 if test or recipient not found, 400 if invalid recipient role or self-share.
    """
    test_stmt = (
        select(Test)
        .where(Test.id == test_id, Test.created_by_id == employer_id)
        .options(selectinload(Test.questions))
    )
    test_res = await db.execute(test_stmt)
    original = test_res.scalar_one_or_none()
    if not original:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Test not found or you do not have permission to access it."
        )

    clean_email = recipient_email.strip().lower()
    user_stmt = select(User).where(User.email == clean_email)
    user_res = await db.execute(user_stmt)
    recipient = user_res.scalar_one_or_none()

    if not recipient:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipient employer not found with this email."
        )

    if recipient.role != RoleEnum.EMPLOYER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Recipient must be a registered employer account."
        )

    if recipient.id == employer_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot share a test with yourself."
        )

    shared_test = Test(
        created_by_id=recipient.id,
        creator_role=RoleEnum.EMPLOYER,
        title=f"{original.title} (Shared)",
        pass_score=original.pass_score,
        duration_minutes=original.duration_minutes,
    )
    db.add(shared_test)
    await db.flush()

    for q in original.questions:
        question = Question(
            test_id=shared_test.id,
            type=q.type,
            content=q.content,
            options=q.options,
            test_cases=q.test_cases,
            correct_answer=q.correct_answer,
            points=q.points,
        )
        db.add(question)

    await db.flush()
    await db.refresh(shared_test)
    logger.info(f"Test ID {test_id} shared by Employer {employer_id} with Employer {recipient.id} as new Test ID {shared_test.id}")
    return shared_test



