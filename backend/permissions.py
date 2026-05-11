"""
Hierarchy-based access control using reporting_to field.
role_level: 1=Super Admin, 2=Admin, 3=Manager, 4=Team Lead, 5=Agent, 6=Operations
"""
import asyncpg

async def get_visible_agent_names(user: dict, pool: asyncpg.Pool) -> list:
    role_level = user.get("role_level", 5)
    user_id = int(user.get("sub", 0))
    user_name = user.get("name", "")

    # Super Admin and Admin see everyone
    if role_level <= 2:
        return []

    # Operations - no call data access
    if role_level == 6:
        return ["__NO_ACCESS__"]

    # Get all users reporting (directly or indirectly) to this user
    rows = await pool.fetch("""
        WITH RECURSIVE hierarchy AS (
            SELECT id, name, role_id, reporting_to
            FROM users WHERE reporting_to = $1 AND is_active = true
            UNION ALL
            SELECT u.id, u.name, u.role_id, u.reporting_to
            FROM users u JOIN hierarchy h ON u.reporting_to = h.id
            WHERE u.is_active = true
        )
        SELECT name FROM hierarchy
    """, user_id)

    agent_names = [r["name"] for r in rows]

    # Agent sees only self
    if role_level == 5:
        return [user_name]

    # Manager/Team Lead: self + all reports
    agent_names.append(user_name)
    return agent_names


def build_hierarchy_filter(agent_names: list, requested_team_id=None) -> str:
    if not agent_names:  # Super Admin / Admin
        if requested_team_id:
            return f"AND agent_name IN (SELECT agent_name FROM team_members WHERE team_id = {requested_team_id} AND agent_name IS NOT NULL)"
        return ""

    if agent_names == ["__NO_ACCESS__"]:
        return "AND 1=0"

    if len(agent_names) == 1:
        safe = agent_names[0].replace("'", "''")
        return f"AND agent_name = '{safe}'"

    safe_names = ",".join(f"'{n.replace(chr(39), chr(39)*2)}'" for n in agent_names)
    return f"AND agent_name IN ({safe_names})"
