"""
Hierarchy-based access control using reporting_to field.
role_level: 1=Super Admin, 2=Manager, 3=Team Lead, 4=Agent
"""
import asyncpg

async def get_visible_agent_names(user: dict, pool: asyncpg.Pool) -> list:
    """Get list of agent names this user can see based on hierarchy."""
    role_level = user.get("role_level", 4)
    user_id = int(user.get("sub", 0))
    user_name = user.get("name", "")

    # Super Admin sees everyone
    if role_level == 1:
        return []  # empty = no filter = all

    # Get all users who report (directly or indirectly) to this user
    rows = await pool.fetch("""
        WITH RECURSIVE hierarchy AS (
            -- Direct reports
            SELECT id, name, role_id, reporting_to
            FROM users
            WHERE reporting_to = $1 AND is_active = true
            UNION ALL
            -- Indirect reports
            SELECT u.id, u.name, u.role_id, u.reporting_to
            FROM users u
            JOIN hierarchy h ON u.reporting_to = h.id
            WHERE u.is_active = true
        )
        SELECT name FROM hierarchy
    """, user_id)

    agent_names = [r["name"] for r in rows]

    # Also include self (for agents viewing own data)
    if role_level == 4:
        return [user_name]

    # Manager/Team Lead: include self + all reports
    agent_names.append(user_name)
    return agent_names


def get_team_filter(user: dict) -> dict:
    role_level = user.get("role_level", 4)
    team_id = user.get("team_id")
    if role_level == 1:
        return {"team_id": None, "agent_name": None, "enforce": False}
    if role_level in (2, 3) and team_id:
        return {"team_id": team_id, "agent_name": None, "enforce": True}
    if role_level == 4:
        return {"team_id": None, "agent_name": user.get("name"), "enforce": True}
    return {"team_id": None, "agent_name": None, "enforce": False}


def build_team_filter(perm: dict, requested_team_id=None) -> str:
    if perm["enforce"]:
        team_id = perm["team_id"]
        agent_name = perm["agent_name"]
        if team_id:
            return f"AND agent_name IN (SELECT COALESCE(agent_name,'__NO_MATCH__') FROM team_members WHERE team_id = {team_id})"
        if agent_name:
            safe = agent_name.replace("'", "''")
            return f"AND agent_name = '{safe}'"
        return "AND 1=0"
    else:
        if requested_team_id:
            return f"AND agent_name IN (SELECT agent_name FROM team_members WHERE team_id = {requested_team_id} AND agent_name IS NOT NULL)"
        return ""


def build_hierarchy_filter(agent_names: list, requested_team_id=None, pool=None) -> str:
    """Build SQL filter based on hierarchy agent names."""
    if not agent_names:  # Super admin
        if requested_team_id:
            return f"AND agent_name IN (SELECT agent_name FROM team_members WHERE team_id = {requested_team_id} AND agent_name IS NOT NULL)"
        return ""
    
    if len(agent_names) == 1:
        safe = agent_names[0].replace("'", "''")
        return f"AND agent_name = '{safe}'"
    
    safe_names = ",".join(f"'{n.replace(chr(39), chr(39)*2)}'" for n in agent_names)
    return f"AND agent_name IN ({safe_names})"
