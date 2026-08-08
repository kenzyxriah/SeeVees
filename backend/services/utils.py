from typing import Any
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql import Select
import hmac
import hashlib
from core.config import SECRET_KEY


async def paginate_query(
    db: AsyncSession,
    stmt: Select,
    start: int = 0,
    limit: int = 10,
) -> dict[str, Any]:
    """
    Perform database-level SQL OFFSET and LIMIT slicing with total count calculation.

    Args:
        db (AsyncSession): Active database session.
        stmt (Select): The base SQLAlchemy select query statement.
        start (int): Starting offset index (default is 0).
        limit (int): Number of items to retrieve (default is 10).

    Returns:
        dict[str, Any]: Dictionary containing:
            - total_count (int): Total count of matching records in database.
            - items (list): List of query results within the requested range.
    """
    start = max(0, start)
    limit = max(1, min(100, limit))

    count_stmt = select(func.count()).select_from(stmt.subquery())
    count_result = await db.execute(count_stmt)
    total_count = count_result.scalar_one() or 0

    paginated_stmt = stmt.offset(start).limit(limit)
    result = await db.execute(paginated_stmt)
    items = list(result.scalars().all())

    return {
        "total_count": total_count,
        "items": items,
    }


def compute_signature(test_id: int, expires_at_str: str, pwd_hash: str) -> str:
    """
    Generate an HMAC signature for test shareable link parameters using SECRET_KEY.

    Args:
        test_id (int): ID of the test.
        expires_at_str (str): ISO format expiration timestamp string.
        pwd_hash (str): Password hash string.

    Returns:
        str: Hexadecimal signature string.
    """

    message = f"{test_id}:{expires_at_str}:{pwd_hash or ''}".encode("utf-8")
    return hmac.new(SECRET_KEY.encode("utf-8"), message, hashlib.sha256).hexdigest()

