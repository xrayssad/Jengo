"""Database-level tests for the Ramani SQL (plans.sql + plans_hardening.sql).

They start a throwaway PostgreSQL cluster in a temporary folder, listening on a
unix socket only (no TCP), apply the SQL there, and delete the folder afterwards.
They never read DATABASE_URL or any other connection string, so they cannot reach
the production database. Skipped when PostgreSQL server binaries are not installed.

Run: cd backend && venv/bin/python -m unittest scripts.test_plans_sql
"""

import glob
import os
import shutil
import subprocess
import tempfile
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))


def _bin(name: str) -> str | None:
    found = shutil.which(name)
    if found:
        return found
    for path in sorted(glob.glob(f"/usr/lib/postgresql/*/bin/{name}"), reverse=True):
        return path
    return None


INITDB = _bin("initdb")
PG_CTL = _bin("pg_ctl")

try:
    import psycopg2
except ImportError:  # pragma: no cover
    psycopg2 = None


@unittest.skipUnless(INITDB and PG_CTL and psycopg2, "PostgreSQL server binaries or psycopg2 not available")
class PlanSqlTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.mkdtemp(prefix="ramani-pg-")
        data = os.path.join(cls.dir, "data")
        subprocess.run([INITDB, "-D", data, "-U", "postgres", "-A", "trust", "--no-sync"], check=True, capture_output=True)
        opts = f"-c listen_addresses='' -c unix_socket_directories='{cls.dir}' -c fsync=off -c max_connections=60"
        subprocess.run([PG_CTL, "-D", data, "-o", opts, "-l", os.path.join(cls.dir, "log"), "-w", "start"], check=True, capture_output=True)
        cls.data = data
        cls.dsn = f"host={cls.dir} dbname=postgres user=postgres"
        with cls.connect() as conn, conn.cursor() as cur:
            for role in ("anon", "authenticated", "service_role"):
                cur.execute(f"create role {role} nologin")
            with open(os.path.join(HERE, "plans.sql")) as handle:
                cur.execute(handle.read())
            # Rows written by the Phase A code before the hardening script: the same buyer
            # asked by call on two different days.
            cls.old_plan, cls.old_buyer = str(uuid.uuid4()), str(uuid.uuid4())
            cur.execute("insert into public.plans (id, seller_id, code, title, status) values (%s, %s, 'RM-OLD001', 'Old', 'published')", (cls.old_plan, str(uuid.uuid4())))
            for days in (3, 1):
                cur.execute(
                    "insert into public.plan_inquiries (plan_id, seller_id, buyer_id, channel, created_at) values (%s, %s, %s, 'call', now() - make_interval(days => %s))",
                    (cls.old_plan, str(uuid.uuid4()), cls.old_buyer, days),
                )
            with open(os.path.join(HERE, "plans_hardening.sql")) as handle:
                cur.execute(handle.read())
            # Running the hardening file twice must also work.
            with open(os.path.join(HERE, "plans_hardening.sql")) as handle:
                cur.execute(handle.read())
            for _ in range(2):  # idempotent
                with open(os.path.join(HERE, "plans_orders.sql")) as handle:
                    cur.execute(handle.read())

    @classmethod
    def tearDownClass(cls):
        subprocess.run([PG_CTL, "-D", cls.data, "-m", "immediate", "stop"], capture_output=True)
        shutil.rmtree(cls.dir, ignore_errors=True)

    @classmethod
    def connect(cls):
        conn = psycopg2.connect(cls.dsn)
        conn.autocommit = True
        return conn

    def one(self, sql: str, args=()):
        with self.connect() as conn, conn.cursor() as cur:
            cur.execute(sql, args)
            return cur.fetchone()

    def new_plan(self) -> str:
        plan = str(uuid.uuid4())
        self.one(
            "insert into public.plans (id, seller_id, code, title, status) values (%s, %s, %s, 'T', 'published') returning id",
            (plan, str(uuid.uuid4()), "RM-" + uuid.uuid4().hex[:6].upper()),
        )
        return plan

    def parallel(self, fn, args_list, workers=16):
        def run(args):
            conn = self.connect()
            try:
                with conn.cursor() as cur:
                    return fn(cur, *args)
            finally:
                conn.close()

        with ThreadPoolExecutor(max_workers=workers) as pool:
            return list(pool.map(run, args_list))

    def test_parallel_views_count_each_viewer_once(self):
        plan = self.new_plan()
        viewers = [f"u:{i}" for i in range(40)] * 3

        def view(cur, viewer):
            cur.execute("select counted from public.plan_record_view(%s, %s, 30)", (plan, viewer))
            return cur.fetchone()[0]

        counted = self.parallel(view, [(v,) for v in viewers])
        self.assertEqual(sum(counted), 40)
        self.assertEqual(self.one("select views_count from public.plans where id = %s", (plan,))[0], 40)

    def test_parallel_saves_are_idempotent(self):
        plan = self.new_plan()
        users = [str(uuid.uuid4()) for _ in range(30)]

        def save(cur, user, on):
            cur.execute("select changed from public.plan_set_saved(%s, %s, %s)", (plan, user, on))
            return cur.fetchone()[0]

        self.parallel(save, [(u, True) for u in users] * 3)
        self.assertEqual(self.one("select saves_count from public.plans where id = %s", (plan,))[0], 30)
        self.assertEqual(self.one("select count(*) from public.plan_saves where plan_id = %s", (plan,))[0], 30)
        self.parallel(save, [(u, False) for u in users[:10]] * 3)
        self.assertEqual(self.one("select saves_count from public.plans where id = %s", (plan,))[0], 20)

    def test_parallel_inquiries_count_once_per_buyer_channel_day(self):
        plan = self.new_plan()
        seller = str(uuid.uuid4())
        buyers = [str(uuid.uuid4()) for _ in range(12)]

        def ask(cur, buyer, channel):
            cur.execute("select counted from public.plan_record_inquiry(%s, %s, %s, %s, 'bei?')", (plan, seller, buyer, channel))
            return cur.fetchone()[0]

        args = [(b, ch) for b in buyers for ch in ("chat", "call")] * 3
        self.assertEqual(sum(self.parallel(ask, args)), 24)
        self.assertEqual(self.one("select inquiries_count from public.plans where id = %s", (plan,))[0], 24)

    def test_parallel_downloads_never_pass_the_limit(self):
        plan = self.new_plan()
        file_id = self.one(
            "insert into public.plan_files (plan_id, seller_id, path, name) values (%s, %s, 'p', 'n.pdf') returning id",
            (plan, str(uuid.uuid4())),
        )[0]

        def take(cur):
            cur.execute("select allowed from public.plan_take_download('plan_files', %s, 5)", (file_id,))
            return cur.fetchone()[0]

        self.assertEqual(sum(self.parallel(take, [()] * 30)), 5)
        self.assertEqual(self.one("select downloads from public.plan_files where id = %s", (file_id,))[0], 5)

    def test_parallel_throttle_allows_exactly_the_limit(self):
        key = f"test:{uuid.uuid4()}"

        def hit(cur):
            cur.execute("select allowed, retry_after from public.plan_throttle_hit(%s, 10, 3600)", (key,))
            return cur.fetchone()

        results = self.parallel(hit, [()] * 40)
        self.assertEqual(sum(1 for allowed, _ in results if allowed), 10)
        self.assertTrue(all(retry >= 1 for _, retry in results))

    def test_functions_are_not_callable_by_client_roles(self):
        for role in ("anon", "authenticated"):
            allowed = self.one("select has_function_privilege(%s, 'public.plan_throttle_hit(text, integer, integer)', 'execute')", (role,))[0]
            self.assertFalse(allowed, role)
        self.assertTrue(self.one("select has_function_privilege('service_role', 'public.plan_set_saved(uuid, uuid, boolean)', 'execute')")[0])

    def test_existing_inquiries_keep_the_day_they_were_made(self):
        days = self.one(
            "select array_agg(day = (created_at at time zone 'UTC')::date) from public.plan_inquiries where plan_id = %s",
            (self.old_plan,),
        )[0]
        self.assertEqual(days, [True, True])

    def test_scan_status_is_constrained(self):
        request = self.one("insert into public.plan_requests (buyer_id, region) values (%s, 'Pwani') returning id", (str(uuid.uuid4()),))[0]
        ok = self.one("insert into public.plan_request_files (request_id, owner_id, path, name, mime) values (%s, %s, 'p', 'n', 'image/jpeg') returning scan_status", (request, str(uuid.uuid4())))
        self.assertEqual(ok[0], "pending")
        with self.assertRaises(psycopg2.errors.CheckViolation):
            self.one("insert into public.plan_request_files (request_id, owner_id, path, name, mime, scan_status) values (%s, %s, 'p', 'n', 'image/jpeg', 'weird') returning id", (request, str(uuid.uuid4())))

    def test_ramani_sql_is_additive(self):
        """No statement in the Ramani migrations may drop, truncate or delete existing data."""
        import re

        for name in ("plans.sql", "plans_hardening.sql", "plans_orders.sql"):
            with open(os.path.join(HERE, name)) as handle:
                sql = re.sub(r"--[^\n]*", "", handle.read()).lower()
            body = re.sub(r"\$\$.*?\$\$", "", sql, flags=re.S)  # function bodies prune their own rows
            for word in (r"\bdrop\s+(table|column|index|schema|constraint|type)", r"\btruncate\b", r"\bdelete\s+from\b", r"\balter\s+column\b", r"\brename\b"):
                self.assertIsNone(re.search(word, body), f"{name}: {word}")

    def test_order_tables(self):
        plan = self.new_plan()
        buyer, seller = str(uuid.uuid4()), str(uuid.uuid4())
        order = self.one(
            "insert into public.plan_orders (code, plan_id, buyer_id, seller_id, license, price) values (%s, %s, %s, %s, 'single_build', 1000) returning id, status",
            ("JO-" + uuid.uuid4().hex[:8], plan, buyer, seller),
        )
        self.assertEqual(order[1], "requested")
        with self.assertRaises(psycopg2.errors.CheckViolation):
            self.one("insert into public.plan_orders (code, plan_id, buyer_id, seller_id, license) values ('JO-X1', %s, %s, %s, 'single_build') returning id", (plan, buyer, buyer))
        with self.assertRaises(psycopg2.errors.CheckViolation):
            self.one("update public.plan_orders set status = 'paid' where id = %s returning id", (order[0],))
        # Conditional transition: only one of many parallel releases wins.
        self.one("update public.plan_orders set status = 'awaiting_payment' where id = %s returning id", (order[0],))

        def release(cur):
            cur.execute("update public.plan_orders set status = 'granted' where id = %s and status in ('awaiting_payment') returning id", (order[0],))
            return cur.fetchone()

        won = [r for r in self.parallel(release, [()] * 12) if r]
        self.assertEqual(len(won), 1)
        self.one("update public.plan_orders set status = 'completed' where id = %s returning id", (order[0],))
        review = (order[0], seller, str(uuid.uuid4()))
        self.one("insert into public.plan_reviews (order_id, designer_id, reviewer_id, accuracy, quality, communication, speed) values (%s, %s, %s, 5, 4, 5, 3) returning id", review)
        with self.assertRaises(psycopg2.errors.UniqueViolation):
            self.one("insert into public.plan_reviews (order_id, designer_id, reviewer_id, accuracy, quality, communication, speed) values (%s, %s, %s, 5, 4, 5, 3) returning id", review)
        with self.assertRaises(psycopg2.errors.CheckViolation):
            self.one("insert into public.plan_reviews (designer_id, reviewer_id, accuracy, quality, communication, speed) values (%s, %s, 5, 4, 5, 3) returning id", (seller, buyer))
        # RLS on and no policies: client roles see nothing even if a grant slips in.
        self.assertTrue(self.one("select bool_and(relrowsecurity) from pg_class where relname in ('plan_orders', 'plan_reviews', 'plan_order_events', 'designer_saves')")[0])
        self.assertEqual(self.one("select count(*) from pg_policies where tablename in ('plan_orders', 'plan_reviews', 'plan_order_events', 'designer_saves')")[0], 0)
        cols = self.one("select count(*) from information_schema.columns where table_name = 'plan_requests' and column_name in ('completed_at', 'engaged_at')")[0]
        self.assertEqual(cols, 2)


if __name__ == "__main__":
    unittest.main()
