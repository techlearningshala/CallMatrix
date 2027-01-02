"""Run with python -m unittest discover -s tests from backend.

Set TEST_DATABASE_URL to a disposable PostgreSQL database for integration tests.
The test account must be able to create and drop an isolated test schema.
"""
import os
import unittest
import uuid
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import asyncpg
from fastapi import HTTPException

from custom_groups import require_group_admin
from routers.custom_groups import GroupCreate, create_group
from routers.users import UserCreate, UserUpdate, create_user, update_user, delete_user


class GroupAuthorizationTests(unittest.TestCase):
    def test_only_admin_levels_can_manage_groups(self):
        for level in (1, 2):
            require_group_admin({"role_level": level})
        for level in (None, 3, 4, 5, 6, 7):
            with self.assertRaises(HTTPException) as error:
                require_group_admin({"role_level": level})
            self.assertEqual(error.exception.status_code, 403)

class UserMutationAuthorizationTests(unittest.IsolatedAsyncioTestCase):
    async def test_non_admin_cannot_create_update_or_delete_users(self):
        pool = AsyncMock()
        user = {"role_level": 5}
        operations = [
            create_user(None, UserCreate(name="Test", email="test@example.org", role_id=1), pool, user),
            update_user(1, UserUpdate(role_id=1), pool, user),
            delete_user(1, pool, user),
        ]
        for operation in operations:
            with self.assertRaises(HTTPException) as error:
                await operation
            self.assertEqual(error.exception.status_code, 403)
        pool.fetchval.assert_not_awaited()
        pool.fetchrow.assert_not_awaited()
        pool.execute.assert_not_awaited()


@unittest.skipUnless(os.getenv("TEST_DATABASE_URL"), "Set TEST_DATABASE_URL for PostgreSQL integration tests")
class GroupIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.schema = "test_groups_" + uuid.uuid4().hex
        self.admin = await asyncpg.connect(os.environ["TEST_DATABASE_URL"])
        await self.admin.execute(f'CREATE SCHEMA "{self.schema}"')
        self.pool = await asyncpg.create_pool(
            os.environ["TEST_DATABASE_URL"], min_size=1, max_size=3,
            server_settings={"search_path": self.schema},
        )
        async with self.pool.acquire() as conn:
            await conn.execute("""
                CREATE TABLE users (
                    id SERIAL PRIMARY KEY, name TEXT, email TEXT, role_id INT,
                    team_id INT, reporting_to INT, agent_number TEXT,
                    is_active BOOLEAN DEFAULT true, password_hash TEXT, created_at TIMESTAMPTZ DEFAULT NOW()
                );
                CREATE TABLE roles (id INT PRIMARY KEY, name TEXT);
                INSERT INTO roles VALUES (4, 'Agent');
                INSERT INTO users (name, email, role_id, team_id, reporting_to)
                VALUES ('Test User', 'test@example.org', 4, 12, 34);
            """)
            await conn.execute((Path(__file__).resolve().parents[1] / "migrations/001_custom_groups.sql").read_text())

    async def asyncTearDown(self):
        await self.pool.close()
        await self.admin.execute(f'DROP SCHEMA "{self.schema}" CASCADE')
        await self.admin.close()

    async def test_group_changes_preserve_hierarchy_and_can_be_cleared(self):
        admin = {"role_level": 1}
        group = await create_group(GroupCreate(name="Extra"), self.pool, admin)
        await update_user(1, UserUpdate(group_ids=[1, group["id"]]), self.pool, admin)
        self.assertEqual(await self.pool.fetchval("SELECT count(*) FROM custom_group_members WHERE user_id = 1"), 2)
        row = await self.pool.fetchrow("SELECT team_id, reporting_to FROM users WHERE id = 1")
        self.assertEqual(tuple(row), (12, 34))
        await update_user(1, UserUpdate(group_ids=[]), self.pool, admin)
        self.assertEqual(await self.pool.fetchval("SELECT count(*) FROM custom_group_members"), 0)
        self.assertEqual(tuple(await self.pool.fetchrow("SELECT team_id, reporting_to FROM users WHERE id = 1")), (12, 34))

    async def test_onboarding_saves_multiple_groups(self):
        with patch("routers.users.auth.hash_password", return_value="test-hash"), patch("routers.users.send_welcome_email"):
            user = await create_user(
                SimpleNamespace(base_url="http://localhost:8000/"),
                UserCreate(name="New User", email="new@example.org", role_id=4,
                           team_id=12, reporting_to=34, group_ids=[1, 2]),
                self.pool, {"role_level": 2},
            )
        self.assertEqual((user["team_id"], user["reporting_to"]), (12, 34))
        self.assertEqual(await self.pool.fetchval(
            "SELECT count(*) FROM custom_group_members WHERE user_id = $1", user["id"]
        ), 2)

    async def test_invalid_group_rolls_back_and_non_admin_is_rejected(self):
        with self.assertRaises(HTTPException) as error:
            await update_user(1, UserUpdate(team_id=99, group_ids=[9999]), self.pool, {"role_level": 1})
        self.assertEqual(error.exception.status_code, 422)
        self.assertEqual(await self.pool.fetchval("SELECT team_id FROM users WHERE id = 1"), 12)
        with self.assertRaises(HTTPException) as error:
            await update_user(1, UserUpdate(group_ids=[]), self.pool, {"role_level": 5})
        self.assertEqual(error.exception.status_code, 403)
