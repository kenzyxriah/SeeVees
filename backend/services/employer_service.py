import secrets
import uuid
import io
import asyncio
import hmac
from datetime import datetime, timedelta, timezone
from typing import Any, Optional, Literal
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
from models.assignment import TestAssignment, AssignmentStatusEnum
from models.submission import Submission
from services.retrieve_service import get_test_by_id
import pandas as pd
from fastapi import BackgroundTasks
from services.email_service import send_email



async def create_test(
    db: AsyncSession,
    employer_id: uuid.UUID,
    title: str,
    duration_minutes: int,
    questions_data: list[dict[str, Any]],
    pass_score: Optional[int] = None,
) -> Test:
    """
    Create a new technical test for an employer.

    Args:
        db (AsyncSession): Database session.
        employer_id (uuid.UUID): Employer User ID.
        title (str): Test title.
        duration_minutes (int): Allowed test time in minutes.
        questions_data (list[dict]): Initial questions to add to the test.
        pass_score (Optional[int]): Minimum passing score, or None if optional.

    Returns:
        Test: Created Test instance.

    """
    test = Test(
        created_by_id=employer_id,
        title=title,
        pass_score=pass_score,
        duration_minutes=duration_minutes,
    )

    db.add(test)
    await db.flush()

    for q in questions_data:
        question = Question(
            test_id=test.id,
            type=q["type"],
            content=q["content"],
            options=q.get("options"),
            test_cases=q.get("test_cases"),
            correct_answer=q["correct_answer"],
            points=q["points"],
        )
        db.add(question)

    await db.flush()
    await db.refresh(test)
    logger.info(f"Test created successfully: ID {test.id}, Title: '{test.title}' by Employer {employer_id}")
    return test


async def duplicate_test(
    db: AsyncSession,
    test_id: int,
    employer_id: uuid.UUID,
) -> Test:
    """
    Duplicate a test owned by an employer, copying its metadata and questions.
    """
    stmt = (
        select(Test)
        .where(Test.id == test_id, Test.created_by_id == employer_id)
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
        created_by_id=employer_id,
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
    logger.info(f"Test duplicated successfully: ID {test_id} -> ID {duplicated.id} by Employer {employer_id}")
    return duplicated


async def delete_test(db: AsyncSession, test_id: int, employer_id: uuid.UUID) -> bool:
    """
    Delete a test owned by an employer.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID to delete.
        employer_id (uuid.UUID): Employer User ID.

    Returns:
        bool: True on success.
    """
    async with db.begin():
        test = await get_test_by_id(db, test_id, employer_id)

        if test.deleted:
            logger.info(f"Test ID {test_id} was already deleted by Employer {employer_id}")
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

    logger.info(f"Test ID {test_id} deactivated by Employer {employer_id}")
    return True


async def update_test_questions(
    db: AsyncSession,
    test_id: int,
    employer_id: uuid.UUID,
    questions_data: list[dict[str, Any]],
) -> list[Question]:
    """
    Update/overwrite all questions for a test, delegating checks to the database constraints.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Target test ID.
        employer_id (uuid.UUID): Employer User ID.
        questions_data (list[dict]): Question payload dicts.

    Returns:
        list[Question]: The updated Question instances.
    """
    test = await get_test_by_id(db, test_id, employer_id)

    new_questions = []
    for q in questions_data:
        question = Question(
            test_id=test.id,
            type=q["type"],
            content=q["content"],
            options=q.get("options"),
            test_cases=q.get("test_cases"),
            correct_answer=q["correct_answer"],
            points=q["points"],
        )
        new_questions.append(question)

    test.questions = new_questions
    db.add(test)
    await db.flush()

    logger.info(f"Updated questions for Test ID {test_id}. New count: {len(new_questions)}")
    return new_questions



async def assign_test_to_candidate(
    db: AsyncSession,
    test_id: int,
    employer_id: uuid.UUID,
    candidate_email: str,
    expires_in_hours: float = 48,
) -> tuple[TestAssignment, str]:
    """
    Assign a test to a candidate email.

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID.
        employer_id (uuid.UUID): Employer User ID.
        candidate_email (str): Candidate email address.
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

    redis_keys = [f"active_assignment:{test_id}:{email}" for email in unique_emails]
    active_tokens = []
    if redis_keys:
        active_tokens = await shared.redis_client.mget(redis_keys)
    else:
        active_tokens = [None] * len(unique_emails)

    total_uploaded = len(unique_emails)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=expires_in_hours)

    async def process_candidate(candidate_email: str, active_token: Optional[str]) -> bool:
        if active_token:
            return False

        token = secrets.token_urlsafe(32)
        
        assignment = TestAssignment(
            test_id=test.id,
            candidate_email=candidate_email,
            unique_token=token,
            status=AssignmentStatusEnum.PENDING,
            expires_at=expires_at,
        )

        db.add(assignment)

        if shared.redis_client:
            redis_key = f"active_assignment:{test_id}:{candidate_email}"
            ttl = max(1, int(expires_in_hours * 3600))
            await shared.redis_client.setex(redis_key, ttl, token)

        access_link = f"{BASE_URL}/assessment/take?token={token}"
        background_tasks.add_task(
            send_email,
            candidate_email=candidate_email,
            test_title=test.title,
            access_link=access_link,
            expires_at=expires_at
        )
        return True

    tasks = [
        process_candidate(email, active_token)
        for email, active_token in zip(unique_emails, active_tokens)
    ]
    
    results = await asyncio.gather(*tasks)
    successfully_assigned = sum(1 for r in results if r)

    if successfully_assigned > 0:
        await db.flush()
        logger.info(f"Bulk assigned {successfully_assigned} candidates to test: {test.title}")

    return {
        "total_uploaded": total_uploaded,
        "successfully_assigned": successfully_assigned,
    }


async def update_test_metadata(
    db: AsyncSession,
    test_id: int,
    employer_id: uuid.UUID,
    title: str,
) -> Test:
    """
    Update test metadata .

    Args:
        db (AsyncSession): Database session.
        test_id (int): Test ID.
        employer_id (uuid.UUID): Employer User ID.
        title (str): New test title.

    Returns:
        Test: Updated test.
    """
    test = await get_test_by_id(db, test_id, employer_id)
    test.title = title
    db.add(test)
    await db.flush()
    await db.refresh(test)
    logger.info(f"Updated metadata for Test ID {test_id}: title='{title}'")
    return test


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


async def verify_share_link(
    db: AsyncSession,
    test_id: int,
    email: str,
    password: Optional[str],
    expires_at_str: str,
    signature: str,
    pwd_hash: Optional[str],
    background_tasks: BackgroundTasks
) -> dict[str, Any]:
    """
    Validate a signed shareable link, verify password, and assign the candidate.

    Args:
        db (AsyncSession): Database session.
        test_id (int): ID of the test.
        email (str): Candidate email address.
        password (Optional[str]): Password entered by candidate.
        expires_at_str (str): Expiration string of the link.
        signature (str): Link signature.
        pwd_hash (Optional[str]): Expected password hash.

    Returns:
        dict[str, Any]: Dictionary containing already_assigned, token, expires_at, and test_title.
    """
    expected_sig = compute_signature(test_id, expires_at_str, pwd_hash or "")
    if not hmac.compare_digest(expected_sig, signature):
        logger.warning(f"Share link verification failed: invalid signature for test {test_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The registration link is invalid or has been modified"
        )

    expires_at = datetime.fromisoformat(expires_at_str)

    now = datetime.now(timezone.utc) if expires_at.tzinfo else datetime.utcnow()
    if expires_at < now:
        logger.warning(f"Share link expired: {expires_at_str} (current time: {now.isoformat()})")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The registration link has expired"
        )

    if pwd_hash:
        if not password or not Crypto.verify_password(password, pwd_hash):
            logger.warning(f"Share link verification failed: invalid password for test {test_id}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid test password"
            )

    stmt = select(Test).where(Test.id == test_id)
    result = await db.execute(stmt)
    test = result.scalar_one_or_none()
    if not test:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="The requested test does not exist"
        )

    assignment_stmt = (
        select(TestAssignment)
        .where(TestAssignment.test_id == test_id)
        .where(TestAssignment.candidate_email == email)
    )
    assignment_result = await db.execute(assignment_stmt)
    assignment = assignment_result.scalar_one_or_none()

    if assignment:
        logger.info(f"Candidate {email} already assigned to test {test_id}")
        return {
            "already_assigned": True,
            "token": assignment.unique_token,
            "expires_at": assignment.expires_at,
            "test_title": test.title
        }

    unique_token = secrets.token_urlsafe(16)
    new_assignment = TestAssignment(
        test_id=test_id,
        candidate_email=email,
        unique_token=unique_token,
        expires_at=expires_at
    )
    db.add(new_assignment)
    await db.flush()
    logger.info(f"Assigned candidate {email} to test {test_id} via shareable link")

    access_link = f"{BASE_URL}/#/assessment/take?token={unique_token}"
    background_tasks.add_task(
        send_email,
        candidate_email=email,
        test_title=test.title,
        access_link=access_link,
        expires_at=expires_at
    )

    return {
        "already_assigned": False,
        "token": unique_token,
        "expires_at": expires_at,
        "test_title": test.title
    }


