"""
Hierarchy-based access control using reporting_to field.
role_level: 1=Super Admin, 2=Admin, 3=Manager, 4=Team Lead, 5=Agent, 6=Operations, 25=Director
"""
import asyncpg

async def get_visible_agent_names(user: dict, pool: asyncpg.Pool) -> list:
    role_level = user.get("role_level", 5)
    user_id = int(user.get("sub", 0))
    user_name = user.get("name", "")
    if role_level <= 2:
        return []
    if role_level == 6:
        return []  # Operations sees all agents like Admin
    if role_level == 7:
        return []  # Cross Auditor sees all agents like Operations
    if role_level == 5:
        return [user_name]
    # Manager, Team Lead, Director — get hierarchy via reporting_to
    hierarchy_rows = await pool.fetch("""
        WITH RECURSIVE hierarchy AS (
            SELECT id, name FROM users WHERE reporting_to = $1 AND is_active = true
            UNION ALL
            SELECT u.id, u.name FROM users u
            JOIN hierarchy h ON u.reporting_to = h.id
            WHERE u.is_active = true
        )
        SELECT name FROM hierarchy
    """, user_id)
    all_names = set([r["name"] for r in hierarchy_rows])
    all_names.add(user_name)
    return list(all_names)

def build_hierarchy_filter(agent_names: list, requested_team_id=None) -> str:
    if not agent_names:
        # Admin/Operations — sees all, apply team filter if requested
        if requested_team_id:
            return f"AND agent_name IN (SELECT agent_name FROM team_members WHERE team_id = {requested_team_id} AND agent_name IS NOT NULL)"
        return ""
    if agent_names == ["__NO_ACCESS__"]:
        return "AND 1=0"
    safe_names = ",".join(f"'{n.replace(chr(39), chr(39)*2)}'" for n in agent_names)
    hierarchy_filter = f"AND agent_name IN ({safe_names})"
    if requested_team_id:
        # Apply both hierarchy AND team filter
        return f"{hierarchy_filter} AND agent_name IN (SELECT agent_name FROM team_members WHERE team_id = {requested_team_id} AND agent_name IS NOT NULL)"
    return hierarchy_filter
