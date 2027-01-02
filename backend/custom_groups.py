"""Custom group membership, independent of teams and reporting relationships."""
from typing import Optional

import asyncpg
from fastapi import HTTPException


def require_group_admin(user: dict) -> None:
    if user.get("role_level") not in (1, 2):
        raise HTTPException(status_code=403, detail="Admin access required for group changes")


async def set_user_groups(conn: asyncpg.Connection, user_id: int, group_ids: Optional[list[int]]) -> None:
    """Replace memberships when supplied. Call inside the user write transaction."""
    if group_ids is None:
        return
    ids = sorted(set(group_ids))
    if ids:
        rows = await conn.fetch("SELECT id FROM custom_groups WHERE id = ANY($1::int[]) FOR KEY SHARE", ids)
        if len(rows) != len(ids):
            raise HTTPException(status_code=422, detail="One or more groups do not exist")
    await conn.execute("DELETE FROM custom_group_members WHERE user_id = $1", user_id)
    if ids:
        await conn.executemany(
            "INSERT INTO custom_group_members (group_id, user_id) VALUES ($1, $2)",
            [(group_id, user_id) for group_id in ids],
        )
