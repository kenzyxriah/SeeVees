from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from core.config import POSTGRES_URL, ENVIRONMENT

args = {"ssl": "require", "statement_cache_size": 0} if ENVIRONMENT == "production" else {}

engine = create_async_engine(
    POSTGRES_URL,
    echo=False,
    pool_pre_ping=True,
    connect_args=args,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
