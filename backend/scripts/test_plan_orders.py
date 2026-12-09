"""Ramani orders (paid outside Jengo), licences, delivery, reviews, requests, saves.

Run: cd backend && venv/bin/python -m unittest scripts.test_plan_orders
In-memory store and mock storage only.
"""

import io
import os
import unittest
from datetime import datetime, timedelta, timezone

from scripts.test_plans import FULL_PLAN, PROFILE, Base, auth, make_app, pdf_bytes  # noqa: F401  (sets dummy env first)

from fastapi.testclient import TestClient  # noqa: E402

from app.plans import config as C  # noqa: E402
from app.plans import licence as L  # noqa: E402
from app.plans import orders as O  # noqa: E402
from app.plans import payments as P  # noqa: E402
from app.plans import rules as R  # noqa: E402
from app.plans import reviews as RV  # noqa: E402


def full_app():
    """Same router order as app.main: reviews, api, orders."""
    from fastapi import FastAPI

    from app import security
    from app.plans import api

    base, db, blobs = make_app()
    app = FastAPI()
    for router in (RV.router, api.router, O.router):
        app.include_router(router)
    app.dependency_overrides[security.current_user] = base.dependency_overrides[security.current_user]
    return app, db, blobs


class OrderBase(Base):
    def setUp(self):
        self.app, self.db, self.blobs = full_app()
        self.client = TestClient(self.app)
        self.db.people.update({
            "buyer": {"id": "buyer", "full_name": "Neema Mollel", "username": "neema"},
            "seller": {"id": "seller", "full_name": "Asha Juma", "username": "asha"},
            "other": {"id": "other", "full_name": "Juma Ali", "username": "juma"},
        })
        self.profile()
        self.plan = self.published(packages=[
            {"name": "PDF", "price": 350000, "license": "single_build", "formats": ["pdf"]},
            {"name": "Bure", "price": 0, "license": "study_set", "formats": ["pdf"]},
        ])
        res = self.client.post(f"/plans/{self.plan['id']}/files", files={"file": ("set.pdf", pdf_bytes(), "application/pdf")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        for row in self.db.tables.get("plan_files", []):
            row["scan_status"] = "clean"
        self.packages = {p["name"]: p["id"] for p in self.db.tables["plan_packages"]}

    def order(self, uid="buyer", package="PDF", **extra):
        return self.client.post(f"/plans/{self.plan['id']}/orders", json={"package_id": self.packages[package], "accept_terms": True, **extra}, headers=auth(uid))

    def act(self, oid, action, uid, **body):
        return self.client.post(f"/plan-orders/{oid}/{action}", json=body, headers=auth(uid))

    def granted(self):
        oid = self.order().json()["id"]
        self.assertEqual(self.act(oid, "accept", "seller").status_code, 200)
        self.assertEqual(self.act(oid, "release", "seller").status_code, 200)
        return oid

    def chat(self):
        return [m["body"] for m in self.db.tables.get("jengo_messages", [])]


class StateMachineTests(OrderBase):
    def test_happy_path(self):
        res = self.order(note="Nahitaji kwa Mbezi")
        self.assertEqual(res.status_code, 200, res.text)
        order = res.json()
        self.assertEqual(order["status"], "requested")
        self.assertEqual(order["snapshot"]["package_name"], "PDF")
        self.assertEqual(order["snapshot"]["list_price"], 350000)
        self.assertEqual(order["price"], 350000)
        self.assertEqual(set(order["actions"]), {"cancel"})
        oid = order["id"]
        # Buyer cannot release or accept.
        self.assertEqual(self.act(oid, "accept", "buyer").status_code, 409)
        self.assertEqual(self.act(oid, "release", "buyer").status_code, 409)
        acc = self.act(oid, "accept", "seller", price=300000, note="Punguzo")
        self.assertEqual(acc.status_code, 200, acc.text)
        self.assertEqual(acc.json()["status"], "awaiting_payment")
        self.assertEqual(acc.json()["price"], 300000)
        # "Nimelipa" records a note only; status unchanged and no access.
        paid = self.act(oid, "mark_paid", "buyer", note="M-Pesa saa 3")
        self.assertEqual(paid.json()["status"], "awaiting_payment")
        self.assertIsNotNone(paid.json()["buyer_paid_at"])
        self.assertFalse(paid.json()["access"])
        self.assertEqual(self.client.get(f"/plan-orders/{oid}/files", headers=auth("buyer")).status_code, 403)
        rel = self.act(oid, "release", "seller")
        self.assertEqual(rel.json()["status"], "granted")
        self.assertTrue(rel.json()["licence_no"].startswith("JL-"))
        self.assertTrue(rel.json()["access"])
        done = self.act(oid, "confirm", "buyer")
        self.assertEqual(done.json()["status"], "completed")
        self.assertIn("review", done.json()["actions"])
        kinds = [e["kind"] for e in self.db.tables["plan_order_events"]]
        self.assertEqual(kinds, ["requested", "accepted", "buyer_marked_paid", "released", "completed"])
        self.assertTrue(all(b.startswith(O.ORDER_MARK) for b in self.chat()))
        self.assertEqual(len(self.chat()), 5)
        self.assertTrue(all(m["kind"] == "plan_dm" for m in self.db.tables["jengo_messages"]))

    def test_free_package_is_granted_at_once(self):
        res = self.order(package="Bure")
        self.assertEqual(res.json()["status"], "granted")
        self.assertTrue(res.json()["access"])

    def test_accept_at_zero_grants(self):
        oid = self.order().json()["id"]
        self.assertEqual(self.act(oid, "accept", "seller", price=0).json()["status"], "granted")

    def test_terms_and_own_plan(self):
        res = self.client.post(f"/plans/{self.plan['id']}/orders", json={"package_id": self.packages["PDF"]}, headers=auth("buyer"))
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.order(uid="seller").status_code, 400)
        self.assertEqual(self.client.post(f"/plans/{self.plan['id']}/orders", json={"package_id": "nope", "accept_terms": True}, headers=auth("buyer")).status_code, 404)

    def test_one_open_order_per_plan(self):
        self.assertEqual(self.order().status_code, 200)
        self.assertEqual(self.order().status_code, 409)

    def test_decline_and_cancel(self):
        oid = self.order().json()["id"]
        self.assertEqual(self.act(oid, "decline", "seller").json()["status"], "declined")
        self.assertEqual(self.act(oid, "cancel", "buyer").status_code, 409)
        oid = self.order().json()["id"]
        self.act(oid, "accept", "seller")
        self.assertEqual(self.act(oid, "cancel", "buyer").json()["status"], "cancelled")
        oid = self.order().json()["id"]
        self.act(oid, "accept", "seller")
        self.act(oid, "release", "seller")
        self.assertEqual(self.act(oid, "cancel", "buyer").status_code, 409)
        self.assertEqual(self.act(oid, "cancel", "seller").status_code, 409)

    def test_requested_orders_expire(self):
        oid = self.order().json()["id"]
        later = datetime.now(timezone.utc) + timedelta(days=C.ORDER_REQUEST_DAYS + 1)
        self.db.clock = lambda: later
        self.assertEqual(self.client.get(f"/plan-orders/{oid}", headers=auth("buyer")).json()["status"], "expired")
        self.assertEqual(self.act(oid, "accept", "seller").status_code, 409)

    def test_dispute_and_admin_resolution(self):
        oid = self.granted()
        self.assertEqual(self.act(oid, "dispute", "buyer", reason="files_wrong", note="short").status_code, 400)
        res = self.act(oid, "dispute", "buyer", reason="files_wrong", note="Faili hazifunguki kabisa")
        self.assertEqual(res.json()["status"], "disputed")
        # Access stays while an admin looks at it, because files were already released.
        self.assertTrue(res.json()["access"])
        self.assertEqual(self.act(oid, "resolve", "buyer", outcome="revoke", note="x").status_code, 409)
        self.db.admins.add("admin")
        self.assertEqual(self.client.get("/admin/plans/orders?status=disputed", headers=auth("admin")).json()["items"][0]["id"], oid)
        self.assertEqual(self.client.get("/admin/plans/orders", headers=auth("buyer")).status_code, 403)
        res = self.act(oid, "resolve", "admin", outcome="revoke", note="Nakala ya mtu mwingine")
        self.assertEqual(res.json()["status"], "revoked")
        self.assertFalse(res.json()["access"])
        self.assertEqual(self.client.get(f"/plan-orders/{oid}/files", headers=auth("buyer")).status_code, 403)
        self.assertFalse(self.client.get(f"/plan-licences/{res.json()['licence_no']}").json()["valid"])

    def test_resolve_restore(self):
        oid = self.order().json()["id"]
        self.act(oid, "accept", "seller")
        self.act(oid, "dispute", "seller", reason="not_paid", note="Sijapokea malipo bado")
        self.db.admins.add("admin")
        self.assertEqual(self.act(oid, "resolve", "admin", outcome="restore", note="Endeleeni").json()["status"], "awaiting_payment")

    def test_refund_off_app_voids_licence(self):
        oid = self.granted()
        no = self.client.get(f"/plan-orders/{oid}", headers=auth("buyer")).json()["licence_no"]
        self.assertEqual(self.act(oid, "refund", "buyer").status_code, 409)
        res = self.act(oid, "refund", "seller", note="Nimerudisha kwa M-Pesa")
        self.assertEqual(res.json()["status"], "refunded")
        self.assertFalse(res.json()["access"])
        self.assertFalse(self.client.get(f"/plan-licences/{no}").json()["valid"])
        self.assertEqual(self.client.post(f"/plan-orders/{oid}/licence", headers=auth("buyer")).status_code, 410)

    def test_admin_revoke(self):
        oid = self.granted()
        self.db.admins.add("admin")
        self.assertEqual(self.act(oid, "revoke", "admin", note="").status_code, 400)
        self.assertEqual(self.act(oid, "revoke", "admin", note="Malalamiko ya hakimiliki").json()["status"], "revoked")

    def test_isolation(self):
        oid = self.order().json()["id"]
        self.assertEqual(self.client.get(f"/plan-orders/{oid}", headers=auth("other")).status_code, 404)
        self.assertEqual(self.act(oid, "accept", "other").status_code, 404)
        self.assertEqual(self.client.get("/plan-orders/mine", headers=auth("other")).json()["items"], [])
        self.assertEqual(len(self.client.get("/plan-orders/mine", headers=auth("buyer")).json()["items"]), 1)
        self.assertEqual(len(self.client.get("/plan-orders/sales", headers=auth("seller")).json()["items"]), 1)
        self.assertEqual(self.client.get("/plan-orders/sales", headers=auth("buyer")).json()["items"], [])

    def test_stale_transition_conflicts(self):
        oid = self.order().json()["id"]
        self.assertEqual(self.act(oid, "accept", "seller").status_code, 200)
        self.assertEqual(self.act(oid, "accept", "seller").status_code, 409)

    def test_rate_limited(self):
        limit = C.RATE_LIMITS["order"][0]
        codes = []
        for i in range(limit + 1):
            oid_res = self.order()
            codes.append(oid_res.status_code)
            if oid_res.status_code == 200:
                self.act(oid_res.json()["id"], "cancel", "buyer")
        self.assertEqual(codes[-1], 429)


class PaymentsOffTests(OrderBase):
    def test_no_payment_route_can_mark_paid(self):
        os.environ.pop("PLANS_PAYMENTS_ENABLED", None)
        self.assertEqual(self.client.get("/plan-payments/status").json(), {"enabled": False, "provider": "none"})
        with self.assertRaises(P.PaymentsNotAvailable):
            P.provider().start({})
        oid = self.order().json()["id"]
        self.act(oid, "accept", "seller")
        for action in ("pay", "simulate", "release", "grant"):
            self.act(oid, action, "buyer")
        self.assertEqual(self.client.get(f"/plan-orders/{oid}", headers=auth("buyer")).json()["status"], "awaiting_payment")


class DeliveryTests(OrderBase):
    def test_stamped_pdf_signed_and_limited(self):
        oid = self.granted()
        items = self.client.get(f"/plan-orders/{oid}/files", headers=auth("buyer")).json()["items"]
        self.assertEqual(len(items), 1)
        fid = items[0]["id"]
        self.assertEqual(self.client.post(f"/plan-orders/{oid}/files/{fid}/link", headers=auth("other")).status_code, 404)
        self.assertEqual(self.client.post(f"/plan-orders/{oid}/files/{fid}/link", headers=auth("seller")).status_code, 404)
        first = self.client.post(f"/plan-orders/{oid}/files/{fid}/link", headers=auth("buyer")).json()
        self.assertEqual(first["expires_in"], 300)
        data = self.blobs.open_signed(first["url"])
        self.assertTrue(data.startswith(b"%PDF"))
        import pypdfium2 as pdfium

        self.assertEqual(len(pdfium.PdfDocument(data)), 2)  # cover page + the plan
        self.assertIn(f"orders/{oid}/", first["url"])
        start = self.blobs.clock()
        self.blobs.clock = lambda: start + 301
        self.assertIsNone(self.blobs.open_signed(first["url"]))
        self.blobs.clock = lambda: start
        for _ in range(C.DOWNLOADS_PER_FILE_PER_DAY - 1):
            self.assertEqual(self.client.post(f"/plan-orders/{oid}/files/{fid}/link", headers=auth("buyer")).status_code, 200)
        self.assertEqual(self.client.post(f"/plan-orders/{oid}/files/{fid}/link", headers=auth("buyer")).status_code, 429)
        audit = [a for a in self.db.tables["plan_audit"] if a.get("action") == "order_download"]
        self.assertEqual(len(audit), C.DOWNLOADS_PER_FILE_PER_DAY)

    def test_unclean_files_are_not_delivered(self):
        for row in self.db.tables["plan_files"]:
            row["scan_status"] = "pending"
        oid = self.granted()
        self.assertEqual(self.client.get(f"/plan-orders/{oid}/files", headers=auth("buyer")).json()["items"], [])

    def test_licence_pdf_and_public_check(self):
        oid = self.granted()
        link = self.client.post(f"/plan-orders/{oid}/licence", headers=auth("buyer")).json()
        self.assertTrue(self.blobs.open_signed(link["url"]).startswith(b"%PDF"))
        self.assertEqual(self.client.post(f"/plan-orders/{oid}/licence", headers=auth("other")).status_code, 404)
        no = self.client.get(f"/plan-orders/{oid}", headers=auth("seller")).json()["licence_no"]
        check = self.client.get(f"/plan-licences/{no.lower()}").json()
        self.assertTrue(check["valid"])
        self.assertEqual(check["licensee"], "N. M.")
        self.assertNotIn("buyer_id", check)
        self.assertEqual(self.client.get("/plan-licences/JL-NOPE").status_code, 404)

    def test_certificate_text(self):
        info = {"licence_no": "JL-AAAA2222", "buyer": "Zuhura Ñ", "seller": "S", "plan_title": "T", "plan_code": "RM-1", "license": "single_build", "issued": datetime.now(), "order_code": "JO-1", "verify_url": "u", "terms_version": C.LICENCE_TERMS_VERSION}
        self.assertTrue(L.certificate_pdf(info).startswith(b"%PDF"))
        self.assertEqual(L.ascii_text("Zuhura Ñ"), "Zuhura N")
        with self.assertRaises(ValueError):
            L.stamp_pdf(b"not a pdf", info)


class ReviewTests(OrderBase):
    SCORES = {"accuracy": 5, "quality": 4, "communication": 5, "speed": 3, "body": "Ramani nzuri"}

    def test_only_after_completed_and_once(self):
        oid = self.granted()
        self.assertEqual(self.client.post(f"/plan-orders/{oid}/review", json=self.SCORES, headers=auth("buyer")).status_code, 409)
        self.act(oid, "confirm", "buyer")
        self.assertEqual(self.client.post(f"/plan-orders/{oid}/review", json=self.SCORES, headers=auth("seller")).status_code, 404)
        self.assertEqual(self.client.post(f"/plan-orders/{oid}/review", json={"accuracy": 5}, headers=auth("buyer")).status_code, 400)
        res = self.client.post(f"/plan-orders/{oid}/review", json=self.SCORES, headers=auth("buyer"))
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["average"], 4.2)
        self.assertEqual(self.client.post(f"/plan-orders/{oid}/review", json=self.SCORES, headers=auth("buyer")).status_code, 409)
        summary = self.client.get(f"/plans/{self.plan['id']}/reviews").json()["summary"]
        self.assertEqual(summary["count"], 1)
        self.assertEqual(self.client.get(f"/plans/{self.plan['id']}").json()["rating"]["count"], 1)
        self.assertEqual(self.client.get("/designers/seller").json()["rating"]["average"], 4.2)
        rid = res.json()["id"]
        self.assertEqual(self.client.post(f"/plan-reviews/{rid}/reply", json={"body": "Asante"}, headers=auth("buyer")).status_code, 404)
        self.assertEqual(self.client.post(f"/plan-reviews/{rid}/reply", json={"body": "Asante"}, headers=auth("seller")).status_code, 200)
        self.assertEqual(self.client.post(f"/plan-reviews/{rid}/reply", json={"body": "Tena"}, headers=auth("seller")).status_code, 409)
        # report and hide
        self.assertEqual(self.client.post(f"/plan-reviews/{rid}/report", json={"reason": "spam"}, headers=auth("other")).status_code, 200)
        self.db.admins.add("admin")
        listed = self.client.get("/admin/plans/reviews", headers=auth("admin")).json()["items"]
        self.assertEqual(listed[0]["id"], rid)
        self.assertEqual(self.client.post(f"/admin/plans/reviews/{rid}/visibility", json={"status": "hidden", "note": "Spam"}, headers=auth("admin")).status_code, 200)
        self.assertEqual(self.client.get(f"/plans/{self.plan['id']}/reviews").json(), {"items": [], "summary": None})

    def test_summary_rules(self):
        self.assertIsNone(R.rating_summary([]))
        self.assertEqual(R.rating_summary([{"accuracy": 5, "quality": 5, "communication": 5, "speed": 5, "status": "hidden"}]), None)


class RequestLifecycleTests(OrderBase):
    def new_request(self):
        res = self.client.post("/plan-requests", json={"region": "Dar es Salaam", "plot_w": 15, "plot_d": 20, "bedrooms": 3, "floors": 1, "budget_low": 500000, "budget_high": 900000, "style_notes": "Kisasa"}, headers=auth("buyer"))
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()["id"]

    def quote(self, rid):
        res = self.client.post(f"/plan-requests/{rid}/quotes", json={"price": 700000, "days": 14, "message": "Naweza kuanza wiki hii"}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()["id"]

    def test_accept_engage_complete_review(self):
        rid = self.new_request()
        qid = self.quote(rid)
        self.assertEqual(self.client.post(f"/plan-requests/{rid}/review", json=ReviewTests.SCORES, headers=auth("buyer")).status_code, 409)
        res = self.client.post(f"/plan-requests/{rid}/quotes/{qid}/accept", headers=auth("buyer"))
        self.assertEqual(res.json()["status"], "awarded")
        engaged = self.client.get("/plan-requests/engaged", headers=auth("seller")).json()["items"]
        self.assertEqual([r["id"] for r in engaged], [rid])
        self.assertEqual(self.client.get("/plan-requests/engaged", headers=auth("other")).json()["items"], [])
        self.assertEqual(self.client.post(f"/plan-requests/{rid}/complete", headers=auth("seller")).status_code, 404)
        self.assertEqual(self.client.post(f"/plan-requests/{rid}/complete", headers=auth("buyer")).json()["status"], "completed")
        res = self.client.post(f"/plan-requests/{rid}/review", json=ReviewTests.SCORES, headers=auth("buyer"))
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["source"], "request")
        self.assertEqual(self.client.post(f"/plan-requests/{rid}/review", json=ReviewTests.SCORES, headers=auth("buyer")).status_code, 409)

    def test_decline_quote(self):
        rid = self.new_request()
        qid = self.quote(rid)
        res = self.client.post(f"/plan-requests/{rid}/quotes/{qid}/decline", headers=auth("buyer"))
        self.assertEqual(res.json()["quotes"][0]["status"], "declined")
        self.assertEqual(self.client.post(f"/plan-requests/{rid}/quotes/{qid}/decline", headers=auth("buyer")).status_code, 409)

    def test_old_requests_expire(self):
        rid = self.new_request()
        row = self.db.get("plan_requests", rid)
        row["created_at"] = (datetime.now(timezone.utc) - timedelta(days=C.REQUEST_OPEN_DAYS + 1)).isoformat()
        self.db.update("plan_requests", rid, {"created_at": row["created_at"]})
        self.assertEqual(self.client.get("/plan-requests/mine", headers=auth("buyer")).json()["items"][0]["status"], "expired")
        res = self.client.post(f"/plan-requests/{rid}/quotes", json={"price": 1, "days": 1, "message": "Habari yako"}, headers=auth("seller"))
        self.assertEqual(res.status_code, 404)


class SavesTests(OrderBase):
    def test_saved_designers_and_plans(self):
        self.assertEqual(self.client.post("/designers/seller/save", json={}, headers=auth("buyer")).json(), {"saved": True})
        self.client.post("/designers/seller/save", json={}, headers=auth("buyer"))
        self.assertEqual(len(self.client.get("/designers-saved", headers=auth("buyer")).json()["items"]), 1)
        self.assertEqual(self.client.get("/designers-saved", headers=auth("other")).json()["items"], [])
        self.client.post("/designers/seller/save", json={"on": False}, headers=auth("buyer"))
        self.assertEqual(self.client.get("/designers-saved", headers=auth("buyer")).json()["items"], [])
        self.assertEqual(self.client.post("/designers/nobody/save", json={}, headers=auth("buyer")).status_code, 404)


class AnalyticsTests(OrderBase):
    def test_dashboard_counts_orders(self):
        self.granted()
        self.order(uid="other")
        dash = self.client.get("/plans-dashboard", headers=auth("seller")).json()
        self.assertEqual(dash["totals"]["orders"], 2)
        self.assertEqual(dash["totals"]["sold"], 1)
        self.assertEqual(dash["totals"]["open_orders"], 1)
        self.assertEqual(dash["totals"]["sold_value"], 350000)
        self.assertEqual(dash["per_plan"][0]["orders"], 2)
        self.assertEqual(self.client.get("/plans-dashboard", headers=auth("buyer")).json()["totals"]["orders"], 0)


class FlagOffTests(OrderBase):
    def test_new_routes_hidden_when_plans_off(self):
        os.environ["PLANS_ENABLED"] = "false"
        try:
            for method, path in (("get", "/plan-orders/mine"), ("get", "/plan-payments/status"), ("get", "/plan-licences/JL-X"), ("get", "/plans/x/reviews"), ("post", "/designers/seller/save"), ("get", "/plans-saved")):
                res = getattr(self.client, method)(path, headers=auth("buyer"))
                self.assertEqual(res.status_code, 404, path)
        finally:
            os.environ["PLANS_ENABLED"] = "true"


class CodeTests(unittest.TestCase):
    def test_short_code(self):
        code = R.short_code("JL", os.urandom(8))
        self.assertRegex(code, r"^JL-[2-9A-HJ-NP-Z]{8}$")
        self.assertEqual(R.initials("neema  mollel"), "N. M.")


if __name__ == "__main__":
    unittest.main()
