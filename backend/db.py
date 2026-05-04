import asyncpg
from typing import Optional

_pool: Optional[asyncpg.Pool] = None


async def init(dsn: str) -> None:
    global _pool
    _pool = await asyncpg.create_pool(dsn, min_size=2, max_size=10)


async def close() -> None:
    if _pool:
        await _pool.close()


def pool() -> asyncpg.Pool:
    return _pool
