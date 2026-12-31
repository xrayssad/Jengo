"""Tests for admin_setup.sql and manage_admin.py.

The SQL runs in a throwaway PostgreSQL cluster on a unix socket. Nothing here reads .env.
Run: cd backend && venv/bin/python -m unittest scripts.test_admin_setup
"""

import os
import shutil
import subprocess
import tempfile
import unittest
import uuid
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from scripts import manage_admin
from scripts.test_plans_sql import HERE, INITDB, PG_CTL, psycopg2

# The state found in the live project: blanket policies, and full grants to the anon key.
BEFORE = """
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
create table public.profiles (id uuid primary key, email text, username text, full_name text, role text default 'user');
create table public.listings (id uuid primary key, status text);
create table public.jengo_messages (id uuid primary key, body text);
alter table public.profiles enable row level security;
alter table public.listings enable row level security;
create policy profiles_all on public.profiles for all using (true) with check (true);
create policy listings_select_all on public.listings for select using (true);
create policy listings_update_all on public.listings for update using (true);
create policy listings_insert_all on public.listings for insert with check (true);
create function public.record_listing_view(uuid, text, int) returns int language sql as 'select 1';
"""


@unittest.skipUnless(INITDB and PG_CTL and psycopg2, "PostgreSQL server binaries or psycopg2 not available")
class AdminSqlTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp(prefix="admin-pg-")
        cls.addClassCleanup(shutil.rmtree, cls.dir, ignore_errors=True)
        data = os.path.join(cls.dir, "data")
        subprocess.run([INITDB, "-D", data, "-U", "postgres", "-A", "trust", "--no-sync"], check=True, capture_output=True)
        opts = f"-c listen_addresses='' -c unix_socket_directories='{cls.dir}' -c fsync=off"
        subprocess.run([PG_CTL, "-D", data, "-o", opts, "-l", os.path.join(cls.dir, "log"), "-w", "start"], check=True, capture_output=True)
        cls.addClassCleanup(subprocess.run, [PG_CTL, "-D", data, "-m", "immediate", "stop"], capture_output=True)
        cls.conn = psycopg2.connect(f"host={cls.dir} dbname=postgres user=postgres")
        cls.conn.autocommit = True
        cls.addClassCleanup(cls.conn.close)
        cls.user = str(uuid.uuid4())
        with cls.conn.cursor() as cur:
            cur.execute(BEFORE)
            cur.execute("insert into public.profiles (id, username) values (%s, 'mtu')", (cls.user,))
        cls.hole = cls.run_as("anon", "update public.profiles set role = 'admin' returning role")
        with open(os.path.join(HERE, "admin_setup.sql")) as handle:
            sql = handle.read()
        with open(os.path.join(HERE, "reports_desk.sql")) as handle:
            sql += handle.read()
        with cls.conn.cursor() as cur:
            cur.execute("update public.profiles set role = 'user'")
            cur.execute(sql)
            cur.execute(sql)

    @classmethod
    def run_as(cls, role, sql):
        with cls.conn.cursor() as cur:
            cur.execute(f"set role {role}")
            try:
                cur.execute(sql)
                return cur.fetchall()
            finally:
                cur.execute("reset role")

    def test_the_hole_was_real(self):
        self.assertEqual(self.hole, [("admin",)])

    def test_public_roles_are_shut_out(self):
        tables = ("profiles", "listings", "jengo_messages", "verification_requests", "verification_audit", "reports")
        for role in ("anon", "authenticated"):
            for table in tables:
                with self.subTest(role=role, table=table), self.assertRaises(psycopg2.errors.InsufficientPrivilege):
                    self.run_as(role, f"select * from public.{table}")
            with self.assertRaises(psycopg2.errors.InsufficientPrivilege):
                self.run_as(role, "update public.profiles set role = 'admin' returning role")
            with self.assertRaises(psycopg2.errors.InsufficientPrivilege):
                self.run_as(role, "select public.record_listing_view(gen_random_uuid(), 'x', 30)")

    def test_service_role_still_works_and_rows_survive(self):
        rows = self.run_as("service_role", "select username, role, is_verified, status from public.profiles")
        self.assertEqual(rows, [("mtu", "user", False, None)])
        self.run_as("service_role", f"insert into public.verification_requests (user_id, type, legal_name, doc_type) values ('{self.user}', 'individual', 'Mtu', 'nida') returning id")
        found = self.run_as("service_role", "insert into public.reports (target_type, target_id, reason_code) values ('listing', 'x', 'scam') returning status")
        self.assertEqual(found, [("open",)])
        self.run_as("service_role", "select public.record_listing_view(gen_random_uuid(), 'x', 30)")

    def test_no_blanket_policies_and_new_tables_start_closed(self):
        with self.conn.cursor() as cur:
            cur.execute("select count(*) from pg_policies where schemaname = 'public'")
            self.assertEqual(cur.fetchone()[0], 0)
            cur.execute("create table public.later (id int)")
        with self.assertRaises(psycopg2.errors.InsufficientPrivilege):
            self.run_as("anon", "select * from public.later")


class ManageAdminTest(unittest.TestCase):
    def setUp(self):
        self.client = MagicMock()
        self.client.table.return_value.update.return_value.eq.return_value.execute.side_effect = lambda: SimpleNamespace(
            data=[{"role": self.client.table.return_value.update.call_args[0][0]["role"]}]
        )
        self.row = {"id": "a", "username": "mmoja", "role": "admin"}

    def go(self, action, others, yes=True):
        with patch.object(manage_admin, "find", return_value=self.row), patch.object(manage_admin, "admins", return_value=[self.row, *others]):
            return manage_admin.run(self.client, action, "mmoja", yes)

    def test_last_admin_cannot_be_removed_or_locked(self):
        for action in ("remove", "lock"):
            with self.assertRaises(SystemExit):
                self.go(action, [])
        self.client.table.return_value.update.assert_not_called()

    def test_nothing_changes_without_yes(self):
        self.assertIn("Would lock", self.go("lock", [{"id": "b"}], yes=False))
        self.client.table.return_value.update.assert_not_called()
        self.client.auth.admin.update_user_by_id.assert_not_called()

    def test_lock_removes_role_and_bans_without_showing_the_password(self):
        out = self.go("lock", [{"id": "b"}])
        self.client.table.return_value.update.assert_called_with({"role": "user"})
        patch_sent = self.client.auth.admin.update_user_by_id.call_args[0][1]
        self.assertEqual(patch_sent["ban_duration"], "876000h")
        self.assertNotIn(patch_sent["password"], out)


if __name__ == "__main__":
    unittest.main()
