"""Ramani tests. They run on an in-memory store and mock storage only.

Run: cd backend && PLANS_ENABLED=true venv/bin/python -m unittest scripts.test_plans
The Supabase variables are set to dummy values below so nothing can reach production.
"""

import io
import os
import unittest
import zipfile
from datetime import date, timedelta
from types import SimpleNamespace

for name in ("SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL"):
    os.environ[name] = "http://127.0.0.1:9" if name == "SUPABASE_URL" else "test-only"
os.environ["PLANS_ENABLED"] = "true"

from fastapi import FastAPI, Header, HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app import security  # noqa: E402
from app.plans import api, store  # noqa: E402
from app.plans import config as C  # noqa: E402
from app.plans import files as F  # noqa: E402
from app.plans import rules as R  # noqa: E402

FUTURE = (date.today() + timedelta(days=365)).isoformat()


def png_bytes(color=(200, 180, 140), size=(400, 300)) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, format="PNG")
    return out.getvalue()


def pdf_bytes() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (600, 400), (255, 255, 255)).save(out, format="PDF")
    return out.getvalue()


def make_app():
    db = store.MemoryStore()
    blobs = store.MemoryFiles()
    store.use(db, blobs)
    security.limiter.hits.clear()
    app = FastAPI()
    app.include_router(api.router)

    def fake_user(authorization: str | None = Header(default=None)):
        if not authorization or not authorization.lower().startswith("bearer "):
            raise HTTPException(status_code=401, detail="Log in first")
        return SimpleNamespace(id=authorization.split(" ", 1)[1])

    app.dependency_overrides[security.current_user] = fake_user
    return app, db, blobs


def auth(uid: str) -> dict:
    return {"Authorization": f"Bearer {uid}"}


PROFILE = {"seller_type": "architect", "display_name": "Asha Designs", "regions": ["Dar es Salaam"], "services": ["custom_plans"], "phone": "+255700000001"}

FULL_PLAN = {
    "title": "Nyumba ya vyumba 3 bungalow",
    "description": "Bungalow ya kisasa yenye vyumba vitatu, sebule kubwa na jiko la wazi.",
    "style": "bungalow",
    "floors": 1,
    "bedrooms": 3,
    "bathrooms": 2,
    "built_area_m2": 120,
    "footprint_w": 12,
    "footprint_d": 10,
    "cost_low": 60000000,
    "cost_high": 85000000,
    "included": {"floor_plans": True, "elevations": True, "boq": True},
    "packages": [{"name": "PDF", "price": 350000, "license": "single_build", "formats": ["pdf"]}],
    "declarations": {"author": True, "not_copied": True, "no_third_party": True, "terms": True},
}


class Base(unittest.TestCase):
    def setUp(self):
        self.app, self.db, self.blobs = make_app()
        self.client = TestClient(self.app)

    def profile(self, uid="seller"):
        res = self.client.put("/designers/me", json=PROFILE, headers=auth(uid))
        self.assertEqual(res.status_code, 200, res.text)

    def verify(self, uid="seller"):
        self.db.insert("designer_registrations", {"user_id": uid, "body": "AQRB", "number": "A123", "expires_on": FUTURE, "status": "verified", "submitted_at": "2026-01-01"})

    def draft(self, uid="seller", **extra):
        res = self.client.post("/plans", json={**FULL_PLAN, **extra}, headers=auth(uid))
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()

    def cover(self, plan_id, uid="seller"):
        res = self.client.post(f"/plans/{plan_id}/media", data={"kind": "cover"}, files={"file": ("cover.png", png_bytes(), "image/png")}, headers=auth(uid))
        self.assertEqual(res.status_code, 200, res.text)

    def published(self, uid="seller", **extra):
        plan = self.draft(uid, **extra)
        self.cover(plan["id"], uid)
        res = self.client.post(f"/plans/{plan['id']}/publish", headers=auth(uid))
        self.assertEqual(res.status_code, 200, res.text)
        return plan


class FlagTests(unittest.TestCase):
    def test_routes_are_hidden_when_the_flag_is_off(self):
        app, _, _ = make_app()
        client = TestClient(app)
        os.environ["PLANS_ENABLED"] = "false"
        try:
            self.assertEqual(client.get("/plans").status_code, 404)
            self.assertEqual(client.get("/designers").status_code, 404)
        finally:
            os.environ["PLANS_ENABLED"] = "true"
        self.assertEqual(client.get("/plans").status_code, 200)

    def test_purchase_flag_needs_plans_flag(self):
        os.environ["PLANS_PURCHASE_ENABLED"] = "true"
        os.environ["PLANS_ENABLED"] = "false"
        try:
            self.assertFalse(C.purchase_enabled())
        finally:
            os.environ["PLANS_ENABLED"] = "true"
            os.environ.pop("PLANS_PURCHASE_ENABLED")


class ReadinessTests(Base):
    def test_unverified_seller_is_limited_to_concept(self):
        self.profile()
        res = self.client.post("/plans", json={**FULL_PLAN, "readiness": "permit_set_signed"}, headers=auth("seller"))
        self.assertEqual(res.status_code, 400)
        res = self.client.post("/plans", json={**FULL_PLAN, "readiness": "developed_design"}, headers=auth("seller"))
        self.assertEqual(res.status_code, 400)
        plan = self.published()
        self.assertTrue(self.client.get(f"/plans/{plan['id']}").json()["concept_label"])

    def test_signed_set_needs_signers_and_valid_dates(self):
        self.profile()
        self.verify()
        plan = self.draft(readiness="permit_set_signed")
        self.cover(plan["id"])
        res = self.client.post(f"/plans/{plan['id']}/publish", headers=auth("seller"))
        self.assertEqual(res.status_code, 400)
        self.assertIn("signers.architect_aqrb", res.json()["detail"])
        signers = {"architect_name": "A. Mushi", "architect_aqrb": "AQRB-1", "architect_valid_until": FUTURE, "engineer_name": "B. Said", "engineer_erb": "ERB-2"}
        res = self.client.patch(f"/plans/{plan['id']}", json={"signers": signers}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/publish", headers=auth("seller")).status_code, 200)
        public = self.client.get(f"/plans/{plan['id']}").json()
        self.assertEqual(public["attributes"]["signers"]["architect_aqrb"], "AQRB-1")
        self.assertTrue(public["seller_verified"])

    def test_expired_signer_blocks_publish(self):
        problems = R.publish_problems(
            {**R.clean_plan({**FULL_PLAN, "readiness": "permit_set_signed", "signers": {"architect_name": "A", "architect_aqrb": "1", "architect_valid_until": "2020-01-01", "engineer_name": "B", "engineer_erb": "2"}})},
            [{"price": 1}],
            seller_verified=True,
            has_cover=True,
        )
        self.assertIn("signers.architect_expired", problems)

    def test_expired_registration_is_not_verified(self):
        self.assertEqual(R.registration_state({"status": "verified", "expires_on": "2020-01-01"}), "expired")
        self.assertEqual(R.registration_state({"status": "verified", "expires_on": FUTURE}), "verified")
        self.assertEqual(R.registration_state(None), "none")

    def test_publish_needs_declarations_and_cover(self):
        self.profile()
        plan = self.draft(declarations={"author": True})
        res = self.client.post(f"/plans/{plan['id']}/publish", headers=auth("seller"))
        detail = res.json()["detail"]
        self.assertIn("declarations.not_copied", detail)
        self.assertIn("cover", detail)

    def test_package_validation(self):
        with self.assertRaises(R.Invalid):
            R.clean_plan({"packages": [{"name": "x", "price": 0, "license": "single_build"}]})
        with self.assertRaises(R.Invalid):
            R.clean_plan({"packages": [{"name": "x", "price": 10, "license": "resell"}]})


class IsolationTests(Base):
    def test_other_users_cannot_edit_or_see_drafts(self):
        self.profile()
        plan = self.draft()
        pid = plan["id"]
        self.assertEqual(self.client.get(f"/plans/{pid}").status_code, 404)
        self.assertEqual(self.client.get(f"/plans/{pid}", headers=auth("intruder")).status_code, 404)
        self.assertEqual(self.client.patch(f"/plans/{pid}", json={"title": "Hacked title"}, headers=auth("intruder")).status_code, 404)
        self.assertEqual(self.client.post(f"/plans/{pid}/publish", headers=auth("intruder")).status_code, 404)
        self.assertEqual(self.client.delete(f"/plans/{pid}", headers=auth("intruder")).status_code, 404)
        self.assertEqual(self.client.get(f"/plans/{pid}/files", headers=auth("intruder")).status_code, 404)
        self.assertEqual(self.client.get("/plans/mine", headers=auth("intruder")).json()["items"], [])
        self.assertEqual(len(self.client.get("/plans/mine", headers=auth("seller")).json()["items"]), 1)

    def test_login_required_for_writes(self):
        self.assertEqual(self.client.post("/plans", json={}).status_code, 401)
        self.assertEqual(self.client.put("/designers/me", json=PROFILE).status_code, 401)
        self.assertEqual(self.client.post("/plan-requests", json={}).status_code, 401)

    def test_creating_a_plan_needs_a_profile(self):
        res = self.client.post("/plans", json=FULL_PLAN, headers=auth("nobody"))
        self.assertEqual(res.status_code, 400)

    def test_declarations_stay_private(self):
        self.profile()
        plan = self.published()
        public = self.client.get(f"/plans/{plan['id']}").json()
        self.assertNotIn("author", public["attributes"]["declarations"])
        own = self.client.get(f"/plans/{plan['id']}", headers=auth("seller")).json()
        self.assertTrue(own["attributes"]["declarations"]["author"])

    def test_admin_routes_need_admin(self):
        self.assertEqual(self.client.get("/admin/plans/registrations", headers=auth("someone")).status_code, 403)
        self.db.admins.add("boss")
        self.assertEqual(self.client.get("/admin/plans/registrations", headers=auth("boss")).status_code, 200)

    def test_removed_plan_cannot_be_republished_by_owner(self):
        self.profile()
        plan = self.published()
        self.db.admins.add("boss")
        res = self.client.post(f"/admin/plans/{plan['id']}/status", json={"status": "removed", "note": "copyright"}, headers=auth("boss"))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/publish", headers=auth("seller")).status_code, 403)
        self.assertEqual(self.client.get(f"/plans/{plan['id']}").status_code, 404)


class UploadTests(Base):
    def test_rejects_mismatched_and_executable_files(self):
        with self.assertRaises(R.Invalid):
            F.check_upload("plan.pdf", "application/pdf", b"MZ\x90\x00 not a pdf", "preview")
        with self.assertRaises(R.Invalid):
            F.check_upload("run.exe", "application/octet-stream", b"MZ\x90\x00", "deliverable")
        with self.assertRaises(R.Invalid):
            F.check_upload("photo.png", "image/png", b"%PDF-1.4 fake", "image")
        with self.assertRaises(R.Invalid):
            F.check_upload("big.png", "image/png", b"\x89PNG\r\n\x1a\n" + b"0" * (C.MAX_IMAGE_BYTES + 1), "image")
        with self.assertRaises(R.Invalid):
            F.check_upload("drawing.dwg", "image/vnd.dwg", b"AC1032", "image")

    def test_zip_with_executable_is_rejected(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as archive:
            archive.writestr("plan.pdf", b"%PDF-1.4")
            archive.writestr("setup.exe", b"MZ")
        with self.assertRaises(R.Invalid):
            F.check_upload("set.zip", "application/zip", buf.getvalue(), "deliverable")
        clean = io.BytesIO()
        with zipfile.ZipFile(clean, "w") as archive:
            archive.writestr("plan.pdf", b"%PDF-1.4")
            archive.writestr("plan.dwg", b"AC1032")
        self.assertEqual(F.check_upload("set.zip", "application/zip", clean.getvalue(), "deliverable").ext, ".zip")

    def test_filenames_are_sanitised(self):
        self.assertEqual(F.safe_name("../../etc/passwd"), "passwd")
        self.assertEqual(F.safe_name("Ramani ya Nyumba (1).PDF"), "Ramani_ya_Nyumba_1.pdf")

    def test_virus_hook_can_reject(self):
        F.set_scanner(lambda data, name: False)
        try:
            with self.assertRaises(R.Invalid):
                F.check_upload("a.png", "image/png", png_bytes(), "image")
        finally:
            F.set_scanner(F.scan_for_viruses)

    def test_preview_is_watermarked_and_original_stays_private(self):
        self.profile()
        plan = self.draft()
        res = self.client.post(f"/plans/{plan['id']}/media", data={"kind": "preview"}, files={"file": ("sheet.pdf", pdf_bytes(), "application/pdf")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        items = res.json()["items"]
        self.assertEqual(len(items), 1)
        buckets = {bucket for bucket, _ in self.blobs.objects}
        self.assertEqual(buckets, {C.PUBLIC_BUCKET, C.PRIVATE_BUCKET})
        public_blobs = [data for (bucket, _), (data, mime) in self.blobs.objects.items() if bucket == C.PUBLIC_BUCKET]
        self.assertTrue(all(blob[:3] == b"\xff\xd8\xff" for blob in public_blobs))
        self.assertNotIn("source_key", str(self.client.get(f"/plans/{plan['id']}", headers=auth("seller")).json()))

    def test_watermark_changes_pixels(self):
        image = Image.new("RGB", (800, 600), (255, 255, 255))
        marked = F.watermark(image, "RM-TEST1")
        self.assertNotEqual(marked.tobytes(), image.convert("RGB").resize(marked.size).tobytes())

    def test_deliverable_link_is_signed_and_limited(self):
        self.profile()
        plan = self.draft()
        res = self.client.post(f"/plans/{plan['id']}/files", files={"file": ("set.pdf", b"%PDF-1.4 test", "application/pdf")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        fid = res.json()["id"]
        for _ in range(C.DOWNLOAD_LIMIT):
            link = self.client.post(f"/plans/{plan['id']}/files/{fid}/link", headers=auth("seller"))
            self.assertEqual(link.status_code, 200)
            self.assertIn("/signed/", link.json()["url"])
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/files/{fid}/link", headers=auth("seller")).status_code, 429)
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/files/{fid}/link", headers=auth("buyer")).status_code, 404)
        with self.assertRaises(ValueError):
            self.blobs.public_url(C.PRIVATE_BUCKET, "x")

    def test_upload_rate_limit(self):
        self.profile()
        plan = self.draft()
        security.limiter.hits["plan-upload:seller"] = [__import__("time").time()] * C.UPLOADS_PER_HOUR
        res = self.client.post(f"/plans/{plan['id']}/media", data={"kind": "gallery"}, files={"file": ("a.png", png_bytes(), "image/png")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 429)


class FitTests(unittest.TestCase):
    def test_fits_tight_and_no(self):
        self.assertEqual(R.plot_fit(20, 30, footprint_w=12, footprint_d=10)["verdict"], "fits")
        tight = R.plot_fit(15.2, 14.6, footprint_w=12, footprint_d=10)
        self.assertEqual(tight["verdict"], "tight")
        self.assertEqual(R.plot_fit(10, 10, footprint_w=12, footprint_d=10)["verdict"], "no")

    def test_rotation_is_tried(self):
        result = R.plot_fit(14, 40, footprint_w=20, footprint_d=10)
        self.assertTrue(result["rotated"])
        self.assertEqual(result["verdict"], "fits")

    def test_custom_setbacks_and_unknown(self):
        self.assertEqual(R.plot_fit(13, 11, footprint_w=12, footprint_d=10, setbacks={"front": 0, "rear": 0, "side": 0})["verdict"], "fits")
        self.assertEqual(R.plot_fit(None, 10, footprint_w=12, footprint_d=10)["verdict"], "unknown")
        self.assertEqual(R.plot_fit(20, 20)["verdict"], "unknown")
        self.assertEqual(R.plot_fit(20, 30, min_plot_w=15, min_plot_d=25)["verdict"], "fits")

    def test_fit_endpoint_and_plot_block(self):
        base = Base()
        base.setUp()
        base.profile()
        plan = base.published()
        res = base.client.get(f"/plans/{plan['id']}/fit", params={"plot_w": 20, "plot_d": 30})
        self.assertEqual(res.json()["verdict"], "fits")
        found = base.client.get("/plans/for-plot", params={"plot_w": 20, "plot_d": 30}).json()["items"]
        self.assertEqual([p["id"] for p in found], [plan["id"]])
        self.assertEqual(base.client.get("/plans/for-plot", params={"plot_w": 8, "plot_d": 8}).json()["items"], [])


class BrowseTests(Base):
    def test_filters_search_and_sort(self):
        self.profile()
        a = self.published()
        b = self.published(title="Ghorofa ya vyumba 4 maisonette", style="maisonette", floors=2, bedrooms=4, built_area_m2=220, footprint_w=14, footprint_d=12, packages=[{"name": "Full", "price": 900000, "license": "unlimited_build"}], included={"floor_plans": True})
        def ids(**params):
            return [p["id"] for p in self.client.get("/plans", params=params).json()["items"]]
        self.assertEqual(set(ids()), {a["id"], b["id"]})
        self.assertEqual(ids(bedrooms=3), [a["id"]])
        self.assertEqual(ids(floors=2), [b["id"]])
        self.assertEqual(ids(boq="true"), [a["id"]])
        self.assertEqual(ids(license="unlimited_build"), [b["id"]])
        self.assertEqual(ids(price_max=400000), [a["id"]])
        self.assertEqual(ids(style="maisonette"), [b["id"]])
        self.assertEqual(ids(plot_w=15, plot_d=16), [a["id"]])
        self.assertEqual(ids(q="ghorofa"), [b["id"]])
        self.assertEqual(ids(q="nyumba ya vyumba 3"), [a["id"]])
        self.assertEqual(ids(q="BoQ"), [a["id"]])
        self.assertEqual(set(ids(q="ramani")), {a["id"], b["id"]})
        self.assertEqual(ids(sort="price_desc")[0], b["id"])
        self.assertEqual(ids(sort="area_asc")[0], a["id"])
        self.assertEqual(ids(verified="true"), [])
        self.assertEqual(set(ids(region="Dar es Salaam")), {a["id"], b["id"]})

    def test_views_are_deduplicated_and_skip_owner(self):
        self.profile()
        plan = self.published()
        self.assertTrue(self.client.post(f"/plans/{plan['id']}/view", headers=auth("buyer")).json()["counted"])
        self.assertFalse(self.client.post(f"/plans/{plan['id']}/view", headers=auth("buyer")).json()["counted"])
        self.assertFalse(self.client.post(f"/plans/{plan['id']}/view", headers=auth("seller")).json()["counted"])

    def test_save_and_inquiry_counters(self):
        self.profile()
        plan = self.published()
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/save", json={"on": True}, headers=auth("buyer")).json()["saves_count"], 1)
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/save", json={"on": True}, headers=auth("buyer")).json()["saves_count"], 1)
        res = self.client.post(f"/plans/{plan['id']}/inquiries", json={"channel": "whatsapp"}, headers=auth("buyer"))
        self.assertEqual(res.json()["phone"], "+255700000001")
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/inquiries", json={"channel": "call"}, headers=auth("seller")).status_code, 400)
        dash = self.client.get("/plans-dashboard", headers=auth("seller")).json()
        self.assertEqual(dash["totals"]["inquiries"], 1)
        self.assertEqual(dash["totals"]["saves"], 1)


class VerificationTests(Base):
    def test_registration_flow(self):
        self.profile()
        form = {"body": "AQRB", "number": "AQRB-77", "expires_on": FUTURE}
        res = self.client.post("/designers/me/registrations", data=form, files={"file": ("cert.pdf", b"%PDF-1.4 cert", "application/pdf")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        reg_id = res.json()["id"]
        again = self.client.post("/designers/me/registrations", data=form, files={"file": ("cert.pdf", b"%PDF-1.4 cert", "application/pdf")}, headers=auth("seller"))
        self.assertEqual(again.status_code, 400)
        public = self.client.get("/designers/seller").json()
        self.assertFalse(public["verified"])
        self.assertEqual(public["registration"]["number"], "")
        self.db.admins.add("boss")
        detail = self.client.get(f"/admin/plans/registrations/{reg_id}", headers=auth("boss")).json()
        self.assertIn("/signed/", detail["document_url"])
        self.assertNotIn("doc_key", detail["registration"])
        self.assertEqual(self.client.post(f"/admin/plans/registrations/{reg_id}/decision", json={"action": "approve", "note": "ok"}, headers=auth("seller")).status_code, 403)
        res = self.client.post(f"/admin/plans/registrations/{reg_id}/decision", json={"action": "approve", "note": "Checked AQRB register"}, headers=auth("boss"))
        self.assertEqual(res.status_code, 200)
        public = self.client.get("/designers/seller").json()
        self.assertTrue(public["verified"])
        self.assertEqual(public["registration"]["number"], "AQRB-77")
        audit = [row["action"] for row in self.db.select("plan_audit", limit=50)]
        self.assertIn("registration_verified", audit)

    def test_expired_registration_rejected_on_submit(self):
        self.profile()
        res = self.client.post("/designers/me/registrations", data={"body": "ERB", "number": "E1", "expires_on": "2020-01-01"}, files={"file": ("c.pdf", b"%PDF-1.4", "application/pdf")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 400)


class RequestTests(Base):
    def test_request_quote_accept_flow(self):
        self.profile("designer")
        self.client.put("/designers/me", json={**PROFILE, "regions": ["Arusha"], "display_name": "Far Away"}, headers=auth("far"))
        brief = {"region": "Dar es Salaam", "plot_w": 15, "plot_d": 20, "bedrooms": 3, "floors": 1, "budget_low": 300000, "budget_high": 800000}
        res = self.client.post("/plan-requests", json=brief, headers=auth("buyer"))
        self.assertEqual(res.status_code, 200, res.text)
        req = res.json()
        self.assertEqual(req["matched"], 1)
        self.assertEqual(len(self.client.get("/plan-requests/inbox", headers=auth("designer")).json()["items"]), 1)
        self.assertEqual(self.client.get("/plan-requests/inbox", headers=auth("far")).json()["items"], [])
        self.assertEqual(self.client.post(f"/plan-requests/{req['id']}/quotes", json={"price": 500000, "days": 14, "message": "Naweza"}, headers=auth("far")).status_code, 403)
        self.assertEqual(self.client.get(f"/plan-requests/{req['id']}", headers=auth("far")).status_code, 404)
        quote = self.client.post(f"/plan-requests/{req['id']}/quotes", json={"price": 500000, "days": 14, "message": "Naweza kuanza wiki hii"}, headers=auth("designer"))
        self.assertEqual(quote.status_code, 200, quote.text)
        mine = self.client.get("/plan-requests/mine", headers=auth("buyer")).json()["items"][0]
        self.assertEqual(len(mine["quotes"]), 1)
        self.assertNotIn("phone", mine["quotes"][0])
        self.assertEqual(self.client.post(f"/plan-requests/{req['id']}/quotes/{mine['quotes'][0]['id']}/accept", headers=auth("designer")).status_code, 404)
        done = self.client.post(f"/plan-requests/{req['id']}/quotes/{mine['quotes'][0]['id']}/accept", headers=auth("buyer")).json()
        self.assertEqual(done["status"], "awarded")
        self.assertEqual(done["quotes"][0]["phone"], "+255700000001")
        self.assertIsNotNone(self.db.get("designer_profiles", "designer")["response_minutes"])

    def test_request_validation(self):
        with self.assertRaises(R.Invalid):
            R.clean_request({"region": "Mars", "plot_area": 400, "bedrooms": 2})
        with self.assertRaises(R.Invalid):
            R.clean_request({"region": "Unguja", "bedrooms": 2})
        self.assertEqual(R.clean_request({"region": "Unguja", "plot_w": 10, "plot_d": 20, "bedrooms": 2})["plot_area"], 200)


class ReportTests(Base):
    def test_reports_reach_the_admin_queue(self):
        self.profile()
        plan = self.published()
        self.assertEqual(self.client.post("/plan-reports", json={"target_type": "plan", "target_id": plan["id"], "reason": "copied_design"}, headers=auth("buyer")).status_code, 200)
        self.assertEqual(self.client.post("/plan-reports", json={"target_type": "plan", "target_id": plan["id"], "reason": "nonsense"}, headers=auth("buyer")).status_code, 400)
        notice = {"claimant_name": "Juma Ali", "contact": "juma@example.com", "original_work": "My design published in 2024", "plan_ref": f"https://jengo.app/plans/{plan['id']}", "good_faith": True, "accurate": True}
        self.assertEqual(self.client.post("/plan-takedown", json=notice).status_code, 200)
        self.assertEqual(self.client.post("/plan-takedown", json={**notice, "accurate": False}).status_code, 400)
        self.db.admins.add("boss")
        items = self.client.get("/admin/plans/reports", headers=auth("boss")).json()["items"]
        self.assertEqual(len(items), 2)
        res = self.client.post(f"/admin/plans/reports/{items[0]['id']}/resolve", json={"action": "pause_plan", "note": "Checking claim"}, headers=auth("boss"))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.db.get("plans", plan["id"])["status"], "paused")
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/publish", headers=auth("seller")).status_code, 403)


class DuplicateTests(Base):
    def test_duplicate_previews_are_flagged(self):
        os.environ["DUPLICATE_PREVIEW_CHECK"] = "true"
        try:
            self.profile("a")
            self.profile("b")
            first = self.draft("a")
            second = self.draft("b")
            sheet = png_bytes((30, 30, 30), (500, 400))
            for uid, plan in (("a", first), ("b", second)):
                res = self.client.post(f"/plans/{plan['id']}/media", data={"kind": "preview"}, files={"file": ("s.png", sheet, "image/png")}, headers=auth(uid))
                self.assertEqual(res.status_code, 200, res.text)
            flags = self.db.select("plan_reports", {"source": "duplicate_check"})
            self.assertEqual(len(flags), 1)
            self.assertEqual(flags[0]["target_id"], second["id"])
        finally:
            os.environ.pop("DUPLICATE_PREVIEW_CHECK")


if __name__ == "__main__":
    unittest.main()
