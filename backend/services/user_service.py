import uuid
import json
from datetime import datetime
from typing import Any, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from fastapi import HTTPException, status

from common.logger import logger
from common.crypto import Crypto
from common import shared
from models.user import User, RoleEnum
from models.test import Test
from models.question import Question
from models.submission import Submission
from models.assignment import TestAssignment
from services.utils import paginate_query
from services.grading_service import grade_submission
from services.retrieve_service import get_test_by_id


def format_profile(user: User) -> dict[str, Any]:
    """
    Format a User database model instance into a clean profile dictionary.

    Args:
        user (User): The SQLAlchemy User model instance.

    Returns:
        dict[str, Any]: Profile dictionary excluding password hash and formatted created_at timestamp.
    """
    return {
        "user_id": str(user.id),
        "email": user.email,
        "username": user.username,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "role": user.role,
        "overview": user.overview,
        "skills": user.skills or [],
        "created_at": user.created_at.strftime("%y-%m-%d %H:%M:%S") if user.created_at else None
    }


PROFILE_CACHE_TTL = 2 * 24 * 60 * 60  # 2 days


def profile_cache_key(user_id: uuid.UUID) -> str:
    return f"user_profile:{user_id}"


async def cache_user_profile(user: User) -> None:
    """
    Persist a user's formatted profile in Redis under ``user_profile:{user_id}``.

    Re-saving is idempotent; there is no invalidation step. Callers simply
    re-save (e.g. after a profile update) to refresh the cached payload.

    Args:
        user (User): The User model instance whose profile should be cached.
    """
    if not shared.redis_client:
        logger.info("Redis unavailable; skipping profile cache save")
        return
    await shared.redis_client.set(
        profile_cache_key(user.id),
        json.dumps(format_profile(user)),
        ex=PROFILE_CACHE_TTL,
    )
    logger.info(f"Cached profile for {user.email} (TTL 2 days)")


async def get_user_profile(db: AsyncSession, user_id: uuid.UUID) -> dict[str, Any]:
    """
    Retrieve and format the profile details of a user by their unique user ID.

    Results are cached in Redis under ``user_profile:{user_id}`` for 2 days and
    served from cache when available.

    Args:
        db (AsyncSession): Database session.
        user_id (uuid.UUID): Unique user UUID.

    Returns:
        dict[str, Any]: Formatted profile dictionary of the user.

    Raises:
        ValueError: If the user does not exist in the database.
    """
    cache_key = profile_cache_key(user_id)

    if shared.redis_client:
        cached = await shared.redis_client.get(cache_key)
        if cached:
            logger.info(f"Profile served from cache for {user_id}")
            return json.loads(cached)

    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        logger.warning(f"Profile fetch failed: User {user_id} not found")
        raise HTTPException(
            status_code=404,
            detail="User profile not found"
        )

    profile = format_profile(user)
    await cache_user_profile(user)
    return profile


async def get_public_user_profile(
    db: AsyncSession,
    user_id: uuid.UUID,
    refresh: bool = False,
) -> dict[str, Any]:
    """
    Build a public shareable profile payload (no auth required).

    Combines the user's basic info and overview/skills with their analytics.
    Accessible by anyone with the share link, so no sensitive data such as
    passwords is included.

    Args:
        db (AsyncSession): Database session.
        user_id (uuid.UUID): UUID of the user whose profile is requested.
        refresh (bool): Skip cached analytics if True.

    Returns:
        dict[str, Any]: Public profile + analytics dictionary.

    Raises:
        HTTPException: 404 if the user does not exist.
    """
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user:
        logger.warning(f"Public profile fetch failed: User {user_id} not found")
        raise HTTPException(
            status_code=404,
            detail="User profile not found"
        )

    profile = format_profile(user)
    analytics = await get_user_analytics(
        db=db,
        user_email=user.email,
        user_id=user.id,
        refresh=refresh,
    )

    logger.info(f"Serving public profile for {user.email}")

    return {
        "profile": profile,
        "analytics": analytics,
    }


async def update_user_profile(
    db: AsyncSession,
    user_id: uuid.UUID,
    password: Optional[str] = None,
    old_password: Optional[str] = None,
    username: Optional[str] = None,
    first_name: Optional[str] = None,
    last_name: Optional[str] = None,
    overview: Optional[str] = None,
    skills: Optional[list[str]] = None
) -> dict[str, Any]:
    """
    Update profile details for a given user ID.

    Args:
        db (AsyncSession): Database session.
        user_id (uuid.UUID): Unique user UUID.
        password (Optional[str], optional): New plaintext password to hash and set.
        old_password (Optional[str], optional): Plaintext old password for verification.
        username (Optional[str], optional): New username. Enforces uniqueness.
        first_name (Optional[str], optional): New first name.
        last_name (Optional[str], optional): New last name.
        overview (Optional[str], optional): Short about/overview text. Pass empty string to clear.
        skills (Optional[list[str]], optional): List of skill tags. Pass empty list to clear.

    Returns:
        dict[str, Any]: The updated and formatted profile dictionary.

    Raises:
        ValueError: If the user is not found or the new username is already taken.
    """
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()


    if not user:
        logger.warning(f"Profile update failed: User {user_id} not found")
        raise HTTPException(
            status_code=404,
            detail="User profile not found"
        )

    if username is not None and username != user.username:
        username_check = select(User).where(User.username == username)
        check_result = await db.execute(username_check)
        if check_result.scalar_one_or_none():
            logger.warning(f"Profile update failed: Username '{username}' already taken")
            raise HTTPException(
                status_code=400,
                detail="Username already taken"
            )
        user.username = username

    if password is not None:
        if not Crypto.verify_password(old_password, user.password_hash):
            raise HTTPException(
                status_code=400,
                detail="Invalid old password."
            )
        user.password_hash = Crypto.hash_password(password)

    if first_name is not None:
        user.first_name = first_name

    if last_name is not None:
        user.last_name = last_name

    if overview is not None:
        user.overview = overview.strip() if isinstance(overview, str) else None

    if skills is not None:
        user.skills = [str(s).strip() for s in skills if str(s).strip()]

    db.add(user)
    await db.flush()

    logger.info(f"User profile updated successfully: {user.email}")
    profile = format_profile(user)
    await cache_user_profile(user)
    return profile



async def create_test_from_draft(
    db,
    employer_id,
    title: str,
    accepted_questions: list[dict],
    duration_minutes: int = 30,
    pass_score: int | None = None,
    creator_role=None,
) -> dict:
    """Persist an employer-accepted AI-drafted test.

    Args:
        db: The async database session.
        employer_id: The UUID of the creating employer.
        title (str): The test title chosen by the user.
        accepted_questions (list[dict]): List of accepted question dicts, each
            with keys matching ``GeneratedQuestion`` (type, content,
            correct_answer, options, test_cases, points).
        duration_minutes (int): Test duration in minutes. Defaults to 30.
        pass_score (int | None): Minimum passing score, or None.
        creator_role: The role of the creator, or None to keep the default.

    Returns:
        dict: The created test summary (id, title, duration_minutes, pass_score).

    Raises:
        HTTPException: If no questions were accepted at all.
        ValueError: If every submitted question was invalid and the test was not created.
    """
    if not accepted_questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot create a test with no accepted questions.",
        )

    questions_data = []
    for question_dict in accepted_questions:

        if isinstance(question_dict.get("correct_answer"), str) and question_dict["correct_answer"].strip() == "":
            question_dict["correct_answer"] = None
        questions_data.append(question_dict)
        
    if questions_data:
        test = await create_test(
            db=db,
            employer_id=employer_id,
            title=title,
            duration_minutes=duration_minutes,
            pass_score=pass_score,
            questions_data=questions_data,
            creator_role=creator_role,
        )
        logger.info(f"AI draft accepted; test created: ID {test.id}, title '{title}'")
        return {
            "id": test.id,
            "title": test.title,
            "duration_minutes": test.duration_minutes,
            "pass_score": test.pass_score,
        }
    logger.warning("All submitted questions were invalid, Test not created")
    raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
    detail="No valid questions were provided to create the test.",
    )


async def create_test(
    db: AsyncSession,
    employer_id: uuid.UUID,
    title: str,
    duration_minutes: int,
    questions_data: list[dict[str, Any]],
    pass_score: Optional[int] = None,
    creator_role: RoleEnum = RoleEnum.EMPLOYER,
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
        creator_role (RoleEnum): Role of the creator. Defaults to EMPLOYER.

    Returns:
        Test: Created Test instance.

    """
    test = Test(
        created_by_id=employer_id,
        title=title,
        pass_score=pass_score,
        duration_minutes=duration_minutes,
        creator_role=creator_role,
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
            correct_answer=q.get("correct_answer"),
            points=q["points"],
        )
        db.add(question)

    await db.flush()
    await db.refresh(test)
    logger.info(f"Test created successfully: ID {test.id}, Title: '{test.title}' by Employer {employer_id}")
    return test


async def get_user_test_questions(
    db: AsyncSession,
    user_id: uuid.UUID,
    test_id: int,
) -> dict[str, Any]:
    """
    Retrieve a user's own test with questions sanitized (no correct answers).

    Args:
        db (AsyncSession): Database session.
        user_id (uuid.UUID): Current authenticated user ID.
        test_id (int): ID of the test.

    Returns:
        dict[str, Any]: Test payload with questions safe to render in a quiz.

    Raises:
        HTTPException: If the test is not found or not owned by the user.
    """
    test = await get_test_by_id(db, test_id=test_id, user_id=user_id)

    safe_questions = [
        {
            "id": str(q.id),
            "type": q.type,
            "content": q.content,
            "options": q.options,
            "points": q.points,
        }
        for q in test.questions
    ]

    return {
        "id": test.id,
        "title": test.title,
        "duration_minutes": test.duration_minutes,
        "pass_score": test.pass_score,
        "questions": safe_questions,
    }


async def save_user_test_draft(
    user_id: uuid.UUID,
    test_id: int,
    answers: dict[str, Any],
) -> None:
    """
    Save a user's in-progress answers for their own test in Redis.

    Args:
        user_id (uuid.UUID): Current authenticated user ID.
        test_id (int): ID of the test being taken.
        answers (dict[str, Any]): Question-id to answer mapping.

    Raises:
        HTTPException: If Redis is not available.
    """
    if not shared.redis_client:
        raise HTTPException(status_code=500, detail="Draft saving is unavailable right now")

    draft_key = f"user_draft:{user_id}:{test_id}"
    await shared.redis_client.set(draft_key, json.dumps(answers), ex=86400)
    logger.info(f"Saved draft for user {user_id} on test {test_id}")


async def get_user_test_draft(
    user_id: uuid.UUID,
    test_id: int,
) -> dict[str, Any]:
    """
    Retrieve a user's saved draft answers for their own test from Redis.

    Args:
        user_id (uuid.UUID): Current authenticated user ID.
        test_id (int): ID of the test being taken.

    Returns:
        dict[str, Any]: Previously saved answers (empty dict if none).
    """
    if not shared.redis_client:
        return {}

    draft_key = f"user_draft:{user_id}:{test_id}"
    cached = await shared.redis_client.get(draft_key)
    return json.loads(cached) if cached else {}


async def submit_user_test(
    db: AsyncSession,
    user_id: uuid.UUID,
    user_email: str,
    test_id: int,
    answers: dict[str, Any],
) -> dict[str, Any]:
    """
    Grade and record a user's own test submission without a token or assignment.

    Args:
        db (AsyncSession): Database session.
        user_id (uuid.UUID): Current authenticated user ID.
        user_email (str): Email from the authenticated user's JWT.
        test_id (int): ID of the test being submitted.
        answers (dict[str, Any]): Question-id to answer mapping.

    Returns:
        dict[str, Any]: Submission summary (id, score, is_passed, submitted_at).

    Raises:
        HTTPException: If the test is not found or not owned by the user.
    """
    test = await get_test_by_id(db, test_id=test_id, user_id=user_id)

    total_score, is_passed, breakdown = await grade_submission(
        questions=test.questions,
        candidate_answers=answers,
        pass_score=test.pass_score,
    )

    submission = Submission(
        test_id=test_id,
        assignment_id=None,
        candidate_email=user_email,
        score=total_score,
        is_passed=is_passed,
        answers=answers,
        submission_breakdown=breakdown,
    )

    db.add(submission)
    await db.flush()
    await db.refresh(submission)

    logger.info(
        f"User test submitted. User: {user_email}, Test: {test_id}, "
        f"Score: {total_score}, Passed: {is_passed}"
    )

    return {
        "submission_id": str(submission.id),
        "test_id": test_id,
        "test_title": test.title,
        "score": submission.score,
        "is_passed": submission.is_passed,
        "submitted_at": submission.submitted_at,
    }


async def retake_user_test(
    db: AsyncSession,
    user_id: uuid.UUID,
    user_email: str,
    submission_id: uuid.UUID,
) -> dict[str, Any]:
    """
    Start a retake of a test the user created themselves, from a past submission.

    Only allowed when the submission has no assignment (i.e. it was not tied to a
    shared/assigned test) and the test's creator is the current user.

    Args:
        db (AsyncSession): Database session.
        user_id (uuid.UUID): Current authenticated user ID.
        user_email (str): Email from the authenticated user's JWT.
        submission_id (uuid.UUID): Past submission to retake.

    Returns:
        dict[str, Any]: Sanitized test payload safe to render in a quiz.

    Raises:
        HTTPException: 404 if submission not found, 403 if retake not permitted.
    """
    stmt = (
        select(Submission)
        .where(Submission.id == submission_id, Submission.candidate_email == user_email)
        .options(
            selectinload(Submission.test).selectinload(Test.questions),
        )
    )
    result = await db.execute(stmt)
    submission = result.scalar_one_or_none()
    if not submission:
        raise HTTPException(status_code=404, detail="Submission not found")

    if submission.assignment_id is not None:
        raise HTTPException(
            status_code=403,
            detail="This submission is tied to an assigned test and cannot be retaken"
        )

    if submission.test is None or submission.test.created_by_id != user_id:
        raise HTTPException(
            status_code=403,
            detail="You can only retake tests you created yourself"
        )

    test = submission.test
    safe_questions = [
        {
            "id": str(q.id),
            "type": q.type,
            "content": q.content,
            "options": q.options,
            "points": q.points,
        }
        for q in test.questions
    ]

    logger.info(
        f"User {user_email} retaking their own test {test.id} from submission {submission_id}"
    )

    return {
        "submission_id": str(submission_id),
        "id": test.id,
        "title": test.title,
        "duration_minutes": test.duration_minutes,
        "pass_score": test.pass_score,
        "questions": safe_questions,
    }


async def get_user_submissions(
    db: AsyncSession,
    user_id: uuid.UUID,
    user_email: str,
    start: int = 0,
    limit: int = 10,
) -> dict[str, Any]:
    """
    Retrieve a paginated list of a user's submissions by their email.

    Args:
        db (AsyncSession): Database session.
        user_id (uuid.UUID): Current authenticated user ID.
        user_email (str): Email from the authenticated user's JWT.
        start (int, optional): Starting offset index. Defaults to 0.
        limit (int, optional): Maximum items to return. Defaults to 10.

    Returns:
        dict[str, Any]: Dictionary containing total_count and items summary.
    """
    stmt = (
        select(Submission)
        .where(Submission.candidate_email == user_email)
        .options(
            selectinload(Submission.test),
        )
        .order_by(Submission.submitted_at.desc())
    )

    paginated_res = await paginate_query(db, stmt, start=start, limit=limit)
    raw_submissions: list[Submission] = paginated_res["items"]

    summary_items = [
        {
            "submission_id": str(sub.id),
            "test_id": sub.test_id,
            "test_title": sub.test.title if sub.test is not None else None,
            "score": sub.score,
            "is_passed": sub.is_passed,
            "submitted_at": sub.submitted_at,
            "can_retake": (
                sub.assignment_id is None
                and sub.test is not None
                and sub.test.created_by_id == user_id
            ),
        }
        for sub in raw_submissions
    ]

    logger.info(f"Retrieved user submissions offset {start}, limit {limit} (Total: {paginated_res['total_count']})")

    return {
        "total_count": paginated_res["total_count"],
        "items": summary_items,
    }


ANALYTICS_CACHE_TTL = 2 * 24 * 60 * 60  # 2 days


def analytics_cache_key(user_email: str, user_id: uuid.UUID) -> str:
    return f"analytics_{user_email}_{user_id}"


async def invalidate_user_analytics(user_email: str, user_id: uuid.UUID) -> None:
    """
    Delete a user's cached analytics payload so it is recomputed on next fetch.

    Args:
        user_email (str): Email from the authenticated user's JWT.
        user_id (uuid.UUID): Current authenticated user ID.
    """
    if not shared.redis_client:
        logger.info("Redis unavailable; skipping analytics cache invalidation")
        return
    await shared.redis_client.delete(analytics_cache_key(user_email, user_id))
    logger.info(f"Invalidated analytics cache for {user_email}")


async def get_user_analytics(
    db: AsyncSession,
    user_email: str,
    user_id: uuid.UUID,
    refresh: bool = False,
) -> dict[str, Any]:
    """
    Aggregate analytics across all of a user's submissions.

    Args:
        db (AsyncSession): Database session.
        user_email (str): Email from the authenticated user's JWT.
        user_id (uuid.UUID): Current authenticated user ID.
        refresh (bool): Skip cache check if True.

    Returns:
        dict[str, Any]: Summary metrics plus per-test, per-type, timeline
        and recent submission breakdowns.
    """
    cache_key = analytics_cache_key(user_email, user_id)

    if shared.redis_client and not refresh:
        cached = await shared.redis_client.get(cache_key)
        if cached:
            logger.info(f"Analytics served from cache for {user_email}")
            return json.loads(cached)

    stmt = (
        select(Submission)
        .where(Submission.candidate_email == user_email)
        .options(
            selectinload(Submission.test),
        )
        .order_by(Submission.submitted_at.asc())
    )
    result = await db.execute(stmt)
    submissions: list[Submission] = list(result.scalars().all())

    stmt_assigns = (
        select(TestAssignment)
        .where(TestAssignment.candidate_email == user_email)
        .options(selectinload(TestAssignment.submission))
    )
    res_assigns = await db.execute(stmt_assigns)
    assignments = list(res_assigns.scalars().all())

    assigned_passed = 0
    assigned_failed = 0
    assigned_not_taken = 0

    for assign in assignments:
        if assign.submission is not None:
            can_retake = (
                assign.submission.assignment_id is None
                and assign.submission.test is not None
                and assign.submission.test.created_by_id == user_id
            )
            if assign.submission.is_passed:
                assigned_passed += 1
            else:
                if can_retake:
                    assigned_not_taken += 1
                else:
                    assigned_failed += 1
        else:
            assigned_not_taken += 1

    assigned_total = len(assignments)
    assigned_pass_rate = round(assigned_passed / assigned_total * 100, 1) if assigned_total > 0 else 0.0

    empty_summary = {
        "total_submissions": 0,
        "tests_taken": 0,
        "own_count": 0,
        "assigned_count": 0,
        "passed": 0,
        "failed": 0,
        "pass_rate": 0,
        "average_score": 0,
        "median_score": 0,
        "best_score": 0,
        "latest_score": 0,
        "questions_attempted": 0,
        "questions_correct": 0,
        "accuracy": 0,
        "assigned_passed": assigned_passed,
        "assigned_failed": assigned_failed,
        "assigned_not_taken": assigned_not_taken,
        "assigned_pass_rate": assigned_pass_rate,
    }

    empty_payload = {
        "summary": empty_summary,
        "score_timeline": [],
        "per_test": [],
        "type_spread": [],
        "recent_submissions": [],
    }

    if not submissions:
        if shared.redis_client:
            await shared.redis_client.set(cache_key, json.dumps(empty_payload), ex=ANALYTICS_CACHE_TTL)
        return empty_payload

    def _score_pct(sub: Submission) -> float:
        breakdown = sub.submission_breakdown or {}
        total_possible = sum(
            item.get("points_possible") or 0
            for item in breakdown.values()
            if isinstance(item, dict)
        )
        if total_possible <= 0:
            return 0.0
        return round(sub.score / total_possible * 100, 1)

    def _attempted(sub: Submission, q_id: str) -> bool:
        answer = (sub.answers or {}).get(q_id)
        return answer is not None and str(answer).strip() != ""

    # Per-submission metrics
    score_pcts: list[float] = []
    timeline: list[dict[str, Any]] = []
    recent_submissions: list[dict[str, Any]] = []

    # Per-test aggregation
    per_test_map: dict[int, dict[str, Any]] = {}

    # Per-question-type aggregation
    type_map: dict[str, dict[str, Any]] = {}

    passed = 0
    own_count = 0
    questions_attempted = 0
    questions_correct = 0

    for sub in submissions:
        pct = _score_pct(sub)
        score_pcts.append(pct)

        if sub.is_passed:
            passed += 1
        if sub.assignment_id is None:
            own_count += 1

        test_title = sub.test.title if sub.test is not None else f"Test #{sub.test_id}"
        submitted_at_iso = sub.submitted_at.isoformat() if sub.submitted_at else None
        timeline.append({
            "date": submitted_at_iso,
            "title": test_title,
            "score_pct": pct,
            "is_passed": sub.is_passed,
            "test_id": sub.test_id,
        })

        recent_submissions.append({
            "date": submitted_at_iso,
            "title": test_title,
            "score_pct": pct,
            "is_passed": sub.is_passed,
            "test_id": sub.test_id,
        })

        if sub.test_id is not None:
            entry = per_test_map.setdefault(sub.test_id, {
                "test_id": sub.test_id,
                "title": test_title,
                "attempts": 0,
                "pcts": [],
            })
            entry["attempts"] += 1
            entry["pcts"].append(pct)

        breakdown = sub.submission_breakdown or {}
        for q_id, item in breakdown.items():
            if not isinstance(item, dict):
                continue
            q_type = item.get("type")
            if not q_type:
                continue
            t_entry = type_map.setdefault(q_type, {"type": q_type, "attempted": 0, "correct": 0})
            if _attempted(sub, q_id):
                t_entry["attempted"] += 1
                questions_attempted += 1
                if item.get("is_correct"):
                    t_entry["correct"] += 1
                    questions_correct += 1

    # Type spread with accuracy
    type_spread = [
        {
            "type": t_entry["type"],
            "attempted": t_entry["attempted"],
            "correct": t_entry["correct"],
            "accuracy": round(t_entry["correct"] / t_entry["attempted"] * 100, 1) if t_entry["attempted"] else 0,
        }
        for t_entry in type_map.values()
    ]

    # Per-test summary
    per_test = [
        {
            "test_id": entry["test_id"],
            "title": entry["title"],
            "attempts": entry["attempts"],
            "avg_score": round(sum(entry["pcts"]) / len(entry["pcts"]), 1),
            "best_score": max(entry["pcts"]),
        }
        for entry in per_test_map.values()
    ]

    total = len(submissions)
    sorted_pcts = sorted(score_pcts)
    n = len(sorted_pcts)
    if n % 2 == 1:
      median = sorted_pcts[n // 2]
    else:
      median = (sorted_pcts[n // 2 - 1] + sorted_pcts[n // 2]) / 2

    summary = {
        "total_submissions": total,
        "tests_taken": len(per_test),
        "own_count": own_count,
        "assigned_count": total - own_count,
        "passed": passed,
        "failed": total - passed,
        "pass_rate": round(passed / total * 100, 1),
        "average_score": round(sum(score_pcts) / total, 1),
        "median_score": round(median, 1),
        "best_score": max(score_pcts),
        "latest_score": score_pcts[-1],
        "questions_attempted": questions_attempted,
        "questions_correct": questions_correct,
        "accuracy": round(questions_correct / questions_attempted * 100, 1) if questions_attempted else 0,
        "assigned_passed": assigned_passed,
        "assigned_failed": assigned_failed,
        "assigned_not_taken": assigned_not_taken,
        "assigned_pass_rate": assigned_pass_rate,
    }

    logger.info(f"Computed analytics for {user_email} across {total} submissions")

    payload = {
        "summary": summary,
        "score_timeline": timeline,
        "per_test": per_test,
        "type_spread": type_spread,
        "recent_submissions": recent_submissions[-8:][::-1],
    }

    if shared.redis_client:
        await shared.redis_client.set(cache_key, json.dumps(payload), ex=ANALYTICS_CACHE_TTL)

    return payload
