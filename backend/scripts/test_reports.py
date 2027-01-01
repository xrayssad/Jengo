"""Report desk rules, against a small in-memory stand-in for the database.

Run: cd backend && venv/bin/python -m unittest scripts.test_reports
"""

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

import app.fit as fit
import app.main as main
from app import admin_inbox, reports, security, trust
from app.plans import store as plan_store
from scripts import manage_admin


class Query:
    def __init__(self, rows):
        self.rows, self.tests, self.patch, self.new, self.cap = rows, [], None, None, None

    def select(self, *_, **__): return self
    def order(self, *_, **__): return self
    def limit(self, n): self.cap = n; return self
    def eq(self, key, value): self.tests.append(lambda r: r.get(key) == value); return self
    def in_(self, key, values): self.tests.append(lambda r: r.get(key) in values); return self
    def update(self, patch): self.patch = patch; return self
    def insert(self, row): self.new = row; return self

    def execute(self):
        if self.new is not None:
            self.rows.append({"id": f"n{len(self.rows)}", "status": "open", **self.new})
            return SimpleNamespace(data=[self.rows[-1]])
        hit = [r for r in self.rows if all(t(r) for t in self.tests)]
        if self.patch is not None:
            for row in hit:
                row.update(self.patch)
        return SimpleNamespace(data=[dict(r) for r in hit][: self.cap])


class ReportsTest(unittest.TestCase):
    def setUp(self):
        self.t = {
            "profiles": [
                {"id": "boss", "username": "boss", "role": "admin"},
                {"id": "own", "username": "mwenye", "full_name": "Mwenye", "role": "user"},
                *({"id": f"u{i}", "username": f"u{i}", "role": "user"} for i in range(4)),
            ],
            "listings": [{"id": "l1", "title": "Chumba", "status": "active", "owner_id": "own"}],
            "reports": [],
            "verification_audit": [],
        }
        fake = SimpleNamespace(table=lambda name: Query(self.t[name]))
        for module in (security, trust, reports, main, fit, admin_inbox):
            p = patch.object(module, "db", lambda: fake)
            p.start()
            self.addCleanup(p.stop)
        sent = patch.object(admin_inbox.mqtt_bus, "publish")  # tests never reach the broker
        self.publish = sent.start()
        self.addCleanup(sent.stop)
        self.uid = "boss"
        main.app.dependency_overrides[security.current_user] = lambda: SimpleNamespace(id=self.uid, user_metadata={})
        self.addCleanup(main.app.dependency_overrides.clear)
        self.http = TestClient(main.app)

    def report(self, who, kind="listing", ident="l1"):
        self.uid = who
        res = self.http.post("/reports", json={"target_type": kind, "target_id": ident, "reason_code": "scam"})
        self.assertEqual(res.status_code, 200, res.text)
        self.uid = "boss"

    def resolve(self, action, kind="listing", ident="l1", note="Nimekagua"):
        return self.http.post("/admin/reports/resolve", json={"target_type": kind, "target_id": ident, "action": action, "note": note})

    def status(self):
        return self.t["listings"][0]["status"]

    def test_only_admins(self):
        self.uid = "u1"
        self.assertEqual(self.http.get("/admin/reports").status_code, 403)
        self.assertEqual(self.resolve("hide").status_code, 403)

    def test_one_person_cannot_hide_a_listing_but_three_can(self):
        for _ in range(4):
            self.report("u0")
        self.assertEqual(self.status(), "active")
        self.report("u1")
        self.report("u2")
        self.assertEqual(self.status(), "rejected")
        item = self.http.get("/admin/reports").json()["items"][0]
        self.assertEqual((item["people"], len(item["reports"]), item["target"]["owner"]["username"]), (3, 6, "mwenye"))

    def test_handled_reports_do_not_count_again(self):
        for who in ("u0", "u1", "u2"):
            self.report(who)
        self.assertEqual(self.resolve("restore").json(), {"ok": True, "closed": 3})
        self.report("u3")
        self.assertEqual(self.status(), "active")

    def test_owner_cannot_lift_an_admin_hide(self):
        self.report("u0")
        self.assertEqual(self.resolve("hide").status_code, 200)
        self.uid = "own"
        for status in ("active", "hidden"):
            self.assertEqual(self.http.patch("/listings/l1/mine", json={"status": status}).status_code, 403)
        self.assertEqual(self.http.post("/listings/l1/availability", json={"status": "active"}).status_code, 403)
        self.assertEqual(self.status(), "rejected")

    def test_owner_can_still_pause_and_resume(self):
        self.uid = "own"
        for status in ("hidden", "active"):
            self.assertEqual(self.http.patch("/listings/l1/mine", json={"status": status}).status_code, 200)
            self.assertEqual(self.status(), status)

    def test_desk_hide_is_a_hold_too(self):
        self.assertEqual(self.http.patch("/admin/listings/l1", json={"status": "hidden"}).status_code, 200)
        self.assertEqual(self.status(), "rejected")

    def test_suspend_by_typed_username_but_never_an_admin(self):
        self.report("u0", "profile", "@mwenye")
        self.report("u0", "profile", "boss")
        with patch.object(main, "_set_account_status") as suspend:
            self.assertEqual(self.resolve("suspend", "profile", "boss").status_code, 400)
            suspend.assert_not_called()
            self.assertEqual(self.resolve("suspend", "profile", "@mwenye").status_code, 200)
            suspend.assert_called_once_with("own", "suspended")

    def test_note_action_and_double_handling(self):
        self.report("u0")
        self.assertEqual(self.resolve("dismiss", note=" ").status_code, 400)
        self.assertEqual(self.resolve("suspend").status_code, 400)
        self.assertEqual(self.resolve("dismiss").status_code, 200)
        self.assertEqual(self.resolve("dismiss").status_code, 409)
        self.assertEqual(self.t["verification_audit"][-1]["action"], "report_dismiss")

    def test_missing_target_can_only_be_dismissed(self):
        self.report("u0", "profile", "hayupo")
        self.assertIsNone(self.http.get("/admin/reports").json()["items"][0]["target"])
        self.assertEqual(self.resolve("suspend", "profile", "hayupo").status_code, 404)
        self.assertEqual(self.resolve("dismiss", "profile", "hayupo").status_code, 200)


    def test_inbox_counts_work_and_is_for_admins(self):
        for table in ("designer_registrations", "plan_orders", "plan_files", "plan_request_files"):
            self.t[table] = []
        self.t["plan_reports"] = [{"id": "p1", "status": "open"}, {"id": "p2", "status": "resolved"}]
        self.t["verification_requests"] = [{"id": "v1", "status": "pending"}, {"id": "v2", "status": "approved"}]
        self.report("u0")
        self.report("u1")
        with patch("app.plans.config.plans_enabled", return_value=True):
            body = self.http.get("/admin/inbox").json()
        self.assertEqual(body["counts"], {"verification": 1, "reports": 1, "plans": 1})
        self.uid = "u1"
        refused = self.http.get("/admin/inbox")
        self.assertEqual(refused.status_code, 403)
        self.assertNotIn("topic", refused.text)

    def test_an_unreadable_queue_is_unknown_not_zero(self):
        with self.assertLogs("uvicorn.error", "WARNING"):
            self.assertIsNone(self.http.get("/admin/inbox").json()["counts"]["verification"])

    def test_signal_says_nothing_about_people(self):
        self.report("u0")
        self.publish.assert_called_once_with(admin_inbox.topic(), {"type": "admin"})
        self.assertNotIn("boss", admin_inbox.topic())
        self.resolve("dismiss")
        self.assertEqual(self.publish.call_count, 2)

    def test_a_broken_signal_does_not_break_the_report(self):
        self.publish.side_effect = RuntimeError("down")
        with self.assertLogs("uvicorn.error", "WARNING"):
            self.report("u0")

    def test_plans_store_signals_admin_work_only(self):
        self.t.update(plan_reports=[], plan_saves=[], plan_orders=[{"id": "o1", "status": "granted"}])
        live = plan_store.SupabaseStore()
        live.insert("plan_saves", {"plan_id": "p"})
        live.transition("plan_orders", "o1", {"granted"}, {"status": "completed"})
        self.publish.assert_not_called()
        live.insert("plan_reports", {"reason": "scam"})
        live.transition("plan_orders", "o1", {"completed"}, {"status": "disputed"})
        self.assertEqual(self.publish.call_count, 2)


class CreateAdminTest(unittest.TestCase):
    def test_password_goes_to_a_private_file_only_and_failure_cleans_up(self):
        client = MagicMock()
        client.table.return_value.select.return_value.ilike.return_value.execute.return_value.data = []
        with tempfile.TemporaryDirectory() as tmp:
            out = manage_admin.create(client, "msimamizi", True, Path(tmp))
            path = Path(tmp) / "jengo-admin-msimamizi.txt"
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            self.assertNotIn(client.auth.admin.create_user.call_args[0][0]["password"], out)
            client.table.return_value.insert.return_value.execute.side_effect = RuntimeError("no")
            with self.assertRaises(RuntimeError):
                manage_admin.create(client, "mwingine", True, Path(tmp))
            client.auth.admin.delete_user.assert_called_once()
            self.assertFalse((Path(tmp) / "jengo-admin-mwingine.txt").exists())


if __name__ == "__main__":
    unittest.main()
