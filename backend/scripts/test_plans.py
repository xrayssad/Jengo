"""Ramani tests. They run on an in-memory store and mock storage only.

Run: cd backend && PLANS_ENABLED=true venv/bin/python -m unittest scripts.test_plans
The Supabase variables are set to dummy values below so nothing can reach production.
"""

import io
import os
import socket
import threading
import unittest
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from types import SimpleNamespace

for name in ("SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL"):
    os.environ[name] = "http://127.0.0.1:9" if name == "SUPABASE_URL" else "test-only"
os.environ["PLANS_ENABLED"] = "true"
os.environ["SCANNER_MODE"] = "optional"
os.environ.pop("CLAMD_HOST", None)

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
    os.environ["SCANNER_MODE"] = "optional"
    F.set_scanner(None)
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

    def test_go_live_defaults(self):
        saved = {k: os.environ.pop(k, None) for k in ("PLANS_ENABLED", "PLANS_PAYMENTS_ENABLED", "DUPLICATE_PREVIEW_CHECK", "SCANNER_MODE", "DEBUG")}
        try:
            self.assertTrue(C.plans_enabled())
            self.assertFalse(C.payments_enabled())
            self.assertTrue(C.duplicate_check_enabled())
            self.assertEqual(C.scanner_mode(), "required")
            os.environ["PLANS_ENABLED"] = "false"
            self.assertFalse(C.plans_enabled())
        finally:
            for k, v in saved.items():
                os.environ.pop(k, None)
                if v is not None:
                    os.environ[k] = v

    def test_purchase_flag_needs_plans_flag(self):
        os.environ["PLANS_PAYMENTS_ENABLED"] = "true"
        os.environ["PLANS_ENABLED"] = "false"
        try:
            self.assertFalse(C.payments_enabled())
        finally:
            os.environ["PLANS_ENABLED"] = "true"
            os.environ.pop("PLANS_PAYMENTS_ENABLED")


class ReadinessTests(Base):
    def test_readiness_rules(self):
        # concept: nothing needed; developed: a declared registration; permit/construction: verified.
        for readiness in ("developed_design", "permit_set_signed", "construction_set"):
            res = self.client.post("/plans", json={**FULL_PLAN, "readiness": readiness}, headers=auth("seller"))
            self.assertEqual(res.status_code, 400, readiness)
            self.assertIn("readiness_unverified", res.json()["detail"])
        res = self.client.post("/designers/me/registrations", data={"body": "AQRB", "number": "A/77", "expires_on": FUTURE}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(self.client.get("/designers/me", headers=auth("seller")).json()["registration_level"], "declared")
        res = self.client.post("/plans", json={**FULL_PLAN, "readiness": "developed_design"}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        self.assertFalse(res.json()["seller_verified"])
        for readiness in ("permit_set_signed", "construction_set"):
            res = self.client.post("/plans", json={**FULL_PLAN, "readiness": readiness}, headers=auth("seller"))
            self.assertEqual(res.status_code, 400, readiness)
        plan = self.published()
        self.assertTrue(self.client.get(f"/plans/{plan['id']}").json()["concept_label"])

    def test_rejected_registration_does_not_count(self):
        self.db.insert("designer_registrations", {"user_id": "seller", "body": "AQRB", "number": "A1", "expires_on": FUTURE, "status": "rejected", "submitted_at": "2026-01-01"})
        res = self.client.post("/plans", json={**FULL_PLAN, "readiness": "developed_design"}, headers=auth("seller"))
        self.assertEqual(res.status_code, 400)


class NoProfileTests(Base):
    def test_anyone_can_post_and_publish_without_a_designer_profile(self):
        self.db.people["seller"] = {"id": "seller", "full_name": "Juma Mmiliki", "phone": "+255711000111"}
        plan = self.published()
        res = self.client.post(f"/plans/{plan['id']}/status", json={"status": "paused"}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        res = self.client.post(f"/plans/{plan['id']}/publish", headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        public = self.client.get(f"/plans/{plan['id']}").json()
        self.assertEqual(public["seller"]["name"], "Juma Mmiliki")
        self.assertEqual(public["attributes"]["seller"]["name"], "")
        self.assertFalse(public["seller"]["has_profile"])
        self.assertNotIn("phone", public["attributes"]["seller"])
        res = self.client.post(f"/plans/{plan['id']}/inquiries", json={"channel": "call"}, headers=auth("buyer"))
        self.assertEqual(res.json()["phone"], "+255711000111")
        mine = self.client.get(f"/plans/{plan['id']}", headers=auth("seller")).json()
        self.assertEqual(mine["attributes"]["seller"]["phone"], "+255711000111")

    def test_plan_seller_identity_is_editable(self):
        plan = self.draft(seller={"type": "owner", "name": "Familia Ally", "phone": "0712 345 678", "whatsapp": ""})
        self.assertEqual(plan["attributes"]["seller"]["name"], "Familia Ally")
        self.assertEqual(plan["attributes"]["seller"]["phone"], "0712345678")
        res = self.client.patch(f"/plans/{plan['id']}", json={"seller": {"type": "owner", "name": "Ally & Sons", "phone": "0712345678"}}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["attributes"]["seller"]["name"], "Ally & Sons")

    def test_directory_lists_only_opted_in_designers(self):
        self.published()
        self.assertEqual(self.client.get("/designers").json()["items"], [])
        self.profile("other")
        self.assertEqual([d["id"] for d in self.client.get("/designers").json()["items"]], ["other"])

    def test_registration_without_profile_or_certificate_waits_for_admin(self):
        res = self.client.post("/designers/me/registrations", data={"body": "ERB", "number": "E/9", "expires_on": FUTURE}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        me = self.client.get("/designers/me", headers=auth("seller")).json()
        self.assertIsNone(me["profile"])
        self.assertEqual(me["registrations"][0]["status"], "pending")
        self.assertFalse(me["verified"])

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
            R.clean_plan({"packages": [{"name": "x", "price": "", "license": "single_build"}]})
        with self.assertRaises(R.Invalid):
            R.clean_plan({"packages": [{"name": "x", "price": -5, "license": "single_build"}]})
        with self.assertRaises(R.Invalid):
            R.clean_plan({"packages": [{"name": "x", "price": 10, "license": "resell"}]})
        # 0 is a free package: ordering it grants at once.
        self.assertEqual(R.clean_plan({"packages": [{"name": "x", "price": 0, "license": "study_set"}]})["packages"][0]["price"], 0)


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

    def test_creating_a_plan_does_not_need_a_profile(self):
        res = self.client.post("/plans", json=FULL_PLAN, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["seller_id"], "seller")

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
            archive.writestr("plan.pdf", pdf_bytes())
            archive.writestr("setup.exe", b"MZ")
        with self.assertRaises(R.Invalid):
            F.check_upload("set.zip", "application/zip", buf.getvalue(), "deliverable")
        clean = io.BytesIO()
        with zipfile.ZipFile(clean, "w") as archive:
            archive.writestr("plan.pdf", pdf_bytes())
            archive.writestr("plan.dwg", b"AC1032")
        self.assertEqual(F.check_upload("set.zip", "application/zip", clean.getvalue(), "deliverable").ext, ".zip")

    def test_filenames_are_sanitised(self):
        self.assertEqual(F.safe_name("../../etc/passwd"), "passwd")
        self.assertEqual(F.safe_name("Ramani ya Nyumba (1).PDF"), "Ramani_ya_Nyumba_1.pdf")

    def test_virus_hook_can_reject(self):
        self.profile()
        plan = self.draft()
        F.set_scanner(lambda data, name: False)
        res = self.client.post(f"/plans/{plan['id']}/files", files={"file": ("set.pdf", pdf_bytes(), "application/pdf")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 400)
        res = self.client.post(f"/plans/{plan['id']}/media", data={"kind": "gallery"}, files={"file": ("a.png", png_bytes(), "image/png")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.blobs.objects, {})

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
        res = self.client.post(f"/plans/{plan['id']}/files", files={"file": ("set.pdf", pdf_bytes(), "application/pdf")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        fid = res.json()["id"]
        for _ in range(C.DOWNLOAD_LIMIT):
            link = self.client.post(f"/plans/{plan['id']}/files/{fid}/link", headers=auth("seller"))
            self.assertEqual(link.status_code, 200)
            self.assertIn("/signed/", link.json()["url"])
            self.assertTrue(self.blobs.open_signed(link.json()["url"]).startswith(b"%PDF-"))
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/files/{fid}/link", headers=auth("seller")).status_code, 429)
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/files/{fid}/link", headers=auth("buyer")).status_code, 404)
        with self.assertRaises(ValueError):
            self.blobs.public_url(C.PRIVATE_BUCKET, "x")

    def test_upload_rate_limit(self):
        self.profile()
        plan = self.draft()
        per_user, _, window = C.RATE_LIMITS["upload"]
        for _ in range(per_user):
            self.db.throttle("plans:upload:u:seller", per_user, window)
        res = self.client.post(f"/plans/{plan['id']}/media", data={"kind": "gallery"}, files={"file": ("a.png", png_bytes(), "image/png")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 429)
        self.assertIn("Retry-After", res.headers)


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
        res = self.client.post("/designers/me/registrations", data=form, files={"file": ("cert.pdf", pdf_bytes(), "application/pdf")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 200, res.text)
        reg_id = res.json()["id"]
        again = self.client.post("/designers/me/registrations", data=form, files={"file": ("cert.pdf", pdf_bytes(), "application/pdf")}, headers=auth("seller"))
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
        res = self.client.post("/designers/me/registrations", data={"body": "ERB", "number": "E1", "expires_on": "2020-01-01"}, files={"file": ("c.pdf", pdf_bytes(), "application/pdf")}, headers=auth("seller"))
        self.assertEqual(res.status_code, 400)


class RequestTests(Base):
    """Custom requests: any seller with a published plan, no designer profile needed."""

    def sellers(self):
        self.published("designer", style="bungalow")
        self.published("far", style="maisonette")
        self.db.people["designer"] = {"full_name": "Baraka Mjenzi", "phone": "+255700000001"}

    def test_request_quote_accept_flow(self):
        self.sellers()
        sent: list = []
        original = api.notify
        api.notify = lambda users, payload: sent.append((list(users), payload))
        try:
            brief = {"region": "Dar es Salaam", "plot_w": 15, "plot_d": 20, "bedrooms": 3, "floors": 1, "budget_low": 300000, "budget_high": 800000, "style_notes": "Bungalow yenye bustani"}
            res = self.client.post("/plan-requests", json=brief, headers=auth("buyer"))
        finally:
            api.notify = original
        self.assertEqual(res.status_code, 200, res.text)
        req = res.json()
        # Matched on published plan data (style), not on profiles.
        self.assertEqual(req["matched"], 1)
        self.assertEqual(sent[0][0], ["designer"])
        self.assertIsNone(self.db.get("designer_profiles", "designer"))
        # Every seller with a published plan sees the brief; others are told to publish first.
        self.assertEqual(len(self.client.get("/plan-requests/inbox", headers=auth("designer")).json()["items"]), 1)
        self.assertEqual(len(self.client.get("/plan-requests/inbox", headers=auth("far")).json()["items"]), 1)
        nobody = self.client.get("/plan-requests/inbox", headers=auth("nobody"))
        self.assertEqual(nobody.status_code, 403)
        self.assertIn("need_published_plan", nobody.text)
        self.assertEqual(self.client.post(f"/plan-requests/{req['id']}/quotes", json={"price": 500000, "days": 14, "message": "Naweza"}, headers=auth("nobody")).status_code, 403)
        self.assertEqual(self.client.get(f"/plan-requests/{req['id']}", headers=auth("nobody")).status_code, 404)
        self.assertEqual(self.client.get(f"/plan-requests/{req['id']}", headers=auth("far")).status_code, 200)
        quote = self.client.post(f"/plan-requests/{req['id']}/quotes", json={"price": 500000, "days": 14, "message": "Naweza kuanza wiki hii"}, headers=auth("designer"))
        self.assertEqual(quote.status_code, 200, quote.text)
        mine = self.client.get("/plan-requests/mine", headers=auth("buyer")).json()["items"][0]
        self.assertEqual(len(mine["quotes"]), 1)
        card = mine["quotes"][0]["designer"]
        self.assertEqual(card["name"], "Baraka Mjenzi")
        self.assertFalse(card["has_profile"])
        self.assertNotIn("phone", mine["quotes"][0])
        self.assertEqual(self.client.post(f"/plan-requests/{req['id']}/quotes/{mine['quotes'][0]['id']}/accept", headers=auth("designer")).status_code, 404)
        done = self.client.post(f"/plan-requests/{req['id']}/quotes/{mine['quotes'][0]['id']}/accept", headers=auth("buyer")).json()
        self.assertEqual(done["status"], "awarded")
        self.assertEqual(done["quotes"][0]["phone"], "+255700000001")

    def test_a_paused_plan_does_not_count(self):
        plan = self.published("designer")
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/status", json={"status": "paused"}, headers=auth("designer")).status_code, 200)
        self.assertEqual(self.client.get("/plan-requests/inbox", headers=auth("designer")).status_code, 403)

    def test_invited_request_goes_to_one_seller_only(self):
        self.sellers()
        direct = self.client.post("/plan-requests", json={"region": "Arusha", "plot_area": 400, "bedrooms": 2, "designer_id": "designer"}, headers=auth("buyer"))
        self.assertEqual(direct.status_code, 200, direct.text)
        rid = direct.json()["id"]
        self.assertEqual(direct.json()["matched"], 1)
        self.assertEqual([r["id"] for r in self.client.get("/plan-requests/inbox", headers=auth("designer")).json()["items"]], [rid])
        self.assertEqual(self.client.get("/plan-requests/inbox", headers=auth("far")).json()["items"], [])
        self.assertEqual(self.client.post(f"/plan-requests/{rid}/quotes", json={"price": 1, "days": 1, "message": "Naweza"}, headers=auth("far")).status_code, 403)
        # A seller with neither a plan nor a profile cannot be invited.
        self.assertEqual(self.client.post("/plan-requests", json={"region": "Arusha", "plot_area": 400, "bedrooms": 2, "designer_id": "nobody"}, headers=auth("buyer")).status_code, 400)

    def test_no_style_named_means_no_notification(self):
        self.sellers()
        res = self.client.post("/plan-requests", json={"region": "Arusha", "plot_area": 400, "bedrooms": 2}, headers=auth("buyer"))
        self.assertEqual(res.json()["matched"], 0)

    def test_style_words(self):
        self.assertEqual(R.request_styles({"style_notes": "Nataka ghorofa ya kisasa"}), {"storey", "modern"})
        self.assertEqual(R.request_styles({"style_notes": "Paa bapa, flat roof"}), {"flat_roof"})
        self.assertEqual(R.request_styles({"style_notes": "Nyumba nzuri"}), set())
        self.assertEqual(R.request_styles({"style_notes": "bungalows"}), set())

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


# ---------------------------------------------------------------- hardening


def gps_jpeg() -> bytes:
    """A JPEG with EXIF GPS data, like a phone photo of a plot."""
    image = Image.new("RGB", (640, 480), (120, 160, 90))
    exif = Image.Exif()
    exif[0x010F] = "PhoneMaker"
    exif[0x8825] = {1: "S", 2: (6.0, 48.0, 0.0), 3: "E", 4: (39.0, 17.0, 0.0)}
    out = io.BytesIO()
    image.save(out, format="JPEG", exif=exif)
    return out.getvalue()


def pdf_with(body: bytes) -> bytes:
    return b"%PDF-1.7\n1 0 obj\n<< " + body + b" >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n"


BRIEF = {"region": "Dar es Salaam", "plot_w": 15, "plot_d": 20, "bedrooms": 3, "floors": 1}


class AttachmentTests(Base):
    def setUp(self):
        super().setUp()
        # "designer" and "far" both have a published plan and so see the brief; neither has a profile.
        self.published("designer")
        self.published("far")
        res = self.client.post("/plan-requests", json={**BRIEF, "style_notes": "bungalow"}, headers=auth("buyer"))
        self.assertEqual(res.status_code, 200, res.text)
        self.req = res.json()["id"]

    def accept(self, uid):
        q = self.client.post(f"/plan-requests/{self.req}/quotes", json={"price": 500000, "days": 14, "message": "Naweza kuanza"}, headers=auth(uid))
        self.assertEqual(q.status_code, 200, q.text)
        res = self.client.post(f"/plan-requests/{self.req}/quotes/{q.json()['id']}/accept", headers=auth("buyer"))
        self.assertEqual(res.status_code, 200, res.text)

    def attach(self, name="kiwanja.jpg", data=None, mime="image/jpeg", uid="buyer"):
        return self.client.post(f"/plan-requests/{self.req}/attachments", files={"file": (name, data if data is not None else gps_jpeg(), mime)}, headers=auth(uid))

    def link(self, aid, uid):
        return self.client.post(f"/plan-requests/{self.req}/attachments/{aid}/link", headers=auth(uid))

    def test_attachment_is_private_and_stripped(self):
        res = self.attach("../../Kiwanja changu (GPS).JPG")
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertEqual(body["scan_status"], "clean")
        self.assertNotIn("url", body)
        self.assertNotIn("path", body)
        self.assertEqual(body["name"], "Kiwanja_changu_GPS.jpg")
        # The sellers' plan covers are public; the request file is the only private object.
        private = {k: v for k, v in self.blobs.objects.items() if k[0] == C.PRIVATE_BUCKET}
        (key, (data, mime)), = private.items()
        self.assertTrue(key[1].startswith(f"requests/{self.req}/"))
        stored = Image.open(io.BytesIO(data))
        self.assertEqual(len(stored.getexif()), 0)
        self.assertNotIn(b"PhoneMaker", data)
        self.assertNotIn("sketch_url", str(self.client.get(f"/plan-requests/{self.req}", headers=auth("buyer")).json()))

    def test_only_allowed_types(self):
        self.assertEqual(self.attach("run.exe", b"MZ\x90\x00", "application/octet-stream").status_code, 400)
        self.assertEqual(self.attach("map.svg", b"<svg onload=alert(1)>", "image/svg+xml").status_code, 400)
        self.assertEqual(self.attach("photo.jpg", b"%PDF-1.4 not a photo", "image/jpeg").status_code, 400)
        self.assertEqual(self.attach("set.zip", b"PK\x03\x04", "application/zip").status_code, 400)
        big = b"\xff\xd8\xff" + b"0" * (C.MAX_ATTACHMENT_BYTES + 1)
        self.assertEqual(self.attach("big.jpg", big).status_code, 400)
        self.assertEqual(self.attach("plan.pdf", pdf_with(b"/OpenAction << /S /JavaScript /JS (app.alert(1)) >>"), "application/pdf").status_code, 400)
        for _ in range(C.MAX_ATTACHMENTS):
            self.assertEqual(self.attach().status_code, 200)
        self.assertEqual(self.attach().status_code, 400)

    def test_who_may_open_an_attachment(self):
        aid = self.attach().json()["id"]
        self.db.admins.add("boss")
        for uid in ("buyer", "boss"):
            res = self.link(aid, uid)
            self.assertEqual(res.status_code, 200, uid)
            self.assertIsNotNone(self.blobs.open_signed(res.json()["url"]), uid)
        # A matching seller who was not invited sees the brief but not the files.
        for uid in ("designer", "far", "stranger"):
            self.assertEqual(self.link(aid, uid).status_code, 404, uid)
        brief = self.client.get(f"/plan-requests/{self.req}", headers=auth("designer")).json()
        self.assertEqual(brief["attachments"], [])
        self.assertEqual(brief["attachments_hidden"], 1)
        self.assertEqual(brief["region"], "Dar es Salaam")
        inbox = self.client.get("/plan-requests/inbox", headers=auth("designer")).json()["items"][0]
        self.assertEqual(inbox["attachments"], [])
        self.assertEqual(inbox["attachments_hidden"], 1)
        self.assertNotIn(aid, str(inbox))
        # Sending a quote alone does not open the files.
        self.client.post(f"/plan-requests/{self.req}/quotes", json={"price": 400000, "days": 10, "message": "Naweza pia"}, headers=auth("far"))
        self.assertEqual(self.link(aid, "far").status_code, 404)
        # The seller whose quote the requester accepts may open them.
        self.accept("designer")
        self.assertEqual(self.link(aid, "designer").status_code, 200)
        self.assertEqual(self.link(aid, "far").status_code, 404)
        self.assertEqual(self.client.post(f"/plan-requests/{self.req}/attachments/{aid}/link").status_code, 401)
        self.assertEqual(self.client.delete(f"/plan-requests/{self.req}/attachments/{aid}", headers=auth("designer")).status_code, 404)
        audit = [a for a in self.db.tables.get("plan_audit", []) if a["action"] == "request_attachment_link"]
        self.assertEqual(len(audit), 3)

    def test_invited_designer_and_quoting_designer_keep_access(self):
        self.published("invited")
        direct = self.client.post("/plan-requests", json={**BRIEF, "region": "Arusha", "designer_id": "invited"}, headers=auth("buyer")).json()["id"]
        res = self.client.post(f"/plan-requests/{direct}/attachments", files={"file": ("a.jpg", gps_jpeg(), "image/jpeg")}, headers=auth("buyer"))
        aid = res.json()["id"]
        self.assertEqual(self.client.post(f"/plan-requests/{direct}/attachments/{aid}/link", headers=auth("invited")).status_code, 200)
        self.assertEqual(self.client.get(f"/plan-requests/{direct}", headers=auth("invited")).json()["attachments"][0]["id"], aid)
        self.assertEqual(self.client.post(f"/plan-requests/{direct}/attachments/{aid}/link", headers=auth("designer")).status_code, 404)

    def test_access_rule(self):
        req = {"buyer_id": "b", "designer_id": "", "accepted_quote_id": "q1"}
        self.assertTrue(R.can_open_attachments("b", req, []))
        self.assertTrue(R.can_open_attachments("x", req, [], admin=True))
        self.assertFalse(R.can_open_attachments("s", req, [{"id": "q2", "designer_id": "s", "status": "sent"}]))
        self.assertTrue(R.can_open_attachments("s", req, [{"id": "q1", "designer_id": "s", "status": "sent"}]))
        self.assertTrue(R.can_open_attachments("s", {**req, "designer_id": "s"}, []))

    def test_signed_link_expires_and_cannot_be_forged(self):
        aid = self.attach().json()["id"]
        url = self.link(aid, "buyer").json()["url"]
        self.assertIsNotNone(self.blobs.open_signed(url))
        self.assertIsNone(self.blobs.open_signed(url.replace("token=", "token=0")))
        path = url.split("/signed/", 1)[1].split("?", 1)[0].split("/", 1)[1]
        self.assertIsNone(self.blobs.open_public(C.PRIVATE_BUCKET, path))
        start = self.blobs.clock()
        self.blobs.clock = lambda: start + C.SIGNED_URL_SECONDS + 1
        self.assertIsNone(self.blobs.open_signed(url))

    def test_pdf_waits_in_quarantine_without_a_scanner(self):
        os.environ["SCANNER_MODE"] = "required"
        res = self.attach("plan.pdf", pdf_bytes(), "application/pdf")
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["scan_status"], "pending")
        self.assertEqual(self.link(res.json()["id"], "buyer").status_code, 409)
        self.assertEqual(self.link(res.json()["id"], "designer").status_code, 404)
        photo = self.attach()
        self.assertEqual(photo.json()["scan_status"], "clean")
        self.accept("designer")
        self.assertEqual(self.link(res.json()["id"], "designer").status_code, 409)
        listed = self.client.get(f"/plan-requests/{self.req}", headers=auth("designer")).json()["attachments"]
        self.assertEqual(listed[0]["scan_status"], "pending")


class ScanTests(Base):
    def deliverable(self, data=None):
        self.profile()
        plan = self.draft()
        res = self.client.post(f"/plans/{plan['id']}/files", files={"file": ("set.pdf", data or pdf_bytes(), "application/pdf")}, headers=auth("seller"))
        return plan, res

    def test_modes(self):
        os.environ["SCANNER_MODE"] = "required"
        self.assertEqual(F.scan(b"x", "a")[0], "pending")
        os.environ["SCANNER_MODE"] = "optional"
        self.assertEqual(F.scan(b"x", "a")[0], "clean")
        os.environ["SCANNER_MODE"] = "disabled"
        self.assertEqual(F.scan(b"x", "a")[0], "clean")
        os.environ["SCANNER_MODE"] = "nonsense"
        os.environ.pop("DEBUG", None)
        self.assertEqual(C.scanner_mode(), "required")

    def test_unavailable_scanner_fails_closed_when_required(self):
        def broken(data, name):
            raise F.ScannerUnavailable("down")

        F.set_scanner(broken)
        os.environ["SCANNER_MODE"] = "required"
        self.assertEqual(F.scan(b"x", "a")[0], "pending")
        os.environ["SCANNER_MODE"] = "optional"
        self.assertEqual(F.scan(b"x", "a")[0], "clean")

    def test_quarantined_deliverable_until_admin_rescan(self):
        os.environ["SCANNER_MODE"] = "required"
        plan, res = self.deliverable()
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["scan_status"], "pending")
        fid = res.json()["id"]
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/files/{fid}/link", headers=auth("seller")).status_code, 409)
        self.assertEqual(self.client.get(f"/plans/{plan['id']}/files", headers=auth("seller")).json()["items"][0]["scan_status"], "pending")
        self.db.admins.add("boss")
        queue = self.client.get("/admin/plans/scans", headers=auth("boss")).json()
        self.assertEqual(queue["mode"], "required")
        self.assertEqual([i["id"] for i in queue["items"]], [fid])
        self.assertEqual(self.client.post(f"/admin/plans/scans/file/{fid}", json={"action": "rescan"}, headers=auth("boss")).status_code, 409)
        self.assertEqual(self.client.post(f"/admin/plans/scans/file/{fid}", json={"action": "clean"}, headers=auth("boss")).status_code, 400)
        self.assertEqual(self.client.post(f"/admin/plans/scans/file/{fid}", json={"action": "rescan"}, headers=auth("seller")).status_code, 403)
        F.set_scanner(lambda data, name: True)
        done = self.client.post(f"/admin/plans/scans/file/{fid}", json={"action": "rescan"}, headers=auth("boss"))
        self.assertEqual(done.json()["scan_status"], "clean")
        self.assertEqual(self.client.post(f"/plans/{plan['id']}/files/{fid}/link", headers=auth("seller")).status_code, 200)

    def test_rejected_file_is_never_stored(self):
        F.set_scanner(lambda data, name: "rejected")
        _, res = self.deliverable()
        self.assertEqual(res.status_code, 400)
        self.assertEqual([k for k in self.blobs.objects if k[0] == C.PRIVATE_BUCKET], [])

    def test_pdf_active_content(self):
        self.assertEqual(F.pdf_problems(pdf_bytes()), [])
        self.assertIn("active:JavaScript", F.pdf_problems(pdf_with(b"/S /JavaScript")))
        self.assertIn("active:JavaScript", F.pdf_problems(pdf_with(b"/S /J#61vaScript")))
        self.assertIn("active:Launch", F.pdf_problems(pdf_with(b"/S /Launch /F (cmd.exe)")))
        self.assertIn("active:EmbeddedFiles", F.pdf_problems(pdf_with(b"/Names << /EmbeddedFiles 2 0 R >>")))
        hidden = zlib.compress(b"<< /Type /Action /S /JavaScript /JS (x) >>")
        packed = b"%PDF-1.7\n2 0 obj\n<< /Type /ObjStm /Filter /FlateDecode /Length " + str(len(hidden)).encode() + b" >>\nstream\n" + hidden + b"\nendstream\nendobj\n%%EOF\n"
        self.assertIn("active:JavaScript", F.pdf_problems(packed))
        self.assertIn("truncated", F.pdf_problems(b"%PDF-1.4 no end"))
        self.assertEqual(F.pdf_problems(pdf_with(b"/JSON (fine) /JSX 1")), [])

    def zipped(self, entries, **kw):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for name, data in entries:
                info = zipfile.ZipInfo(name)
                for key, value in kw.items():
                    setattr(info, key, value)
                archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)
        return buf.getvalue()

    def test_archive_rules(self):
        self.assertEqual(F.zip_problems(self.zipped([("set/plan.pdf", pdf_bytes())])), [])
        self.assertIn("nested archive", F.zip_problems(self.zipped([("inner.zip", b"PK")])))
        self.assertIn("path", F.zip_problems(self.zipped([("../../etc/x.pdf", pdf_bytes())])))
        self.assertIn("depth", F.zip_problems(self.zipped([("/".join(["d"] * 12) + "/x.pdf", pdf_bytes())])))
        self.assertIn("symlink", F.zip_problems(self.zipped([("link.pdf", b"/etc/passwd")], external_attr=0o120777 << 16)))
        self.assertIn("executable", F.zip_problems(self.zipped([("readme.txt", b"\x7fELF....")])))
        self.assertIn("pdf active content", F.zip_problems(self.zipped([("plan.pdf", pdf_with(b"/S /JavaScript"))])))
        self.assertIn("compression ratio", F.zip_problems(self.zipped([("bomb.dxf", b"0" * (5 * C.MB))])))
        many = self.zipped([(f"f{i}.dxf", b"0") for i in range(C.ZIP_MAX_ENTRIES + 1)])
        self.assertEqual(F.zip_problems(many), ["too many entries"])
        # Mark the entry encrypted in the local and central headers, as zip tools do.
        raw = bytearray(self.zipped([("a.pdf", pdf_bytes())]))
        raw[6] |= 0x1
        central = raw.find(b"PK\x01\x02")
        raw[central + 8] |= 0x1
        self.assertIn("encrypted", F.zip_problems(bytes(raw)))

    def test_image_pixel_cap(self):
        old = C.MAX_IMAGE_PIXELS
        C.MAX_IMAGE_PIXELS = 1000
        try:
            with self.assertRaises(R.Invalid):
                F.check_upload("a.png", "image/png", png_bytes(size=(100, 100)), "image")
        finally:
            C.MAX_IMAGE_PIXELS = old

    def test_clamd_protocol(self):
        replies = iter([b"stream: OK\0", b"stream: Eicar-Signature FOUND\0"])
        server = socket.socket()
        server.bind(("127.0.0.1", 0))
        server.listen(2)

        def serve():
            for _ in range(2):
                conn, _ = server.accept()
                with conn:
                    got = b""
                    while not got.endswith(b"\0\0\0\0"):
                        part = conn.recv(65536)
                        if not part:
                            break
                        got += part
                    assert got.startswith(b"zINSTREAM\0")
                    conn.sendall(next(replies))

        thread = threading.Thread(target=serve, daemon=True)
        thread.start()
        scanner = F.ClamdScanner("127.0.0.1", server.getsockname()[1], timeout=5)
        self.assertEqual(scanner.scan(b"hello" * 30000, "a.pdf"), "clean")
        self.assertEqual(scanner.scan(b"X5O!P%@AP", "eicar.pdf"), "rejected")
        thread.join(5)
        server.close()
        with self.assertRaises(F.ScannerUnavailable):
            F.ClamdScanner("127.0.0.1", 9, timeout=1).scan(b"x", "a")


class CounterTests(Base):
    def run_parallel(self, calls, workers=16):
        def run(call):
            client = TestClient(self.app)
            return call(client)

        with ThreadPoolExecutor(max_workers=workers) as pool:
            return list(pool.map(run, calls))

    def test_parallel_views_count_each_viewer_once(self):
        self.profile()
        plan = self.published()
        url = f"/plans/{plan['id']}/view"
        calls = [lambda c, i=i: c.post(url, headers={"x-device-id": f"dev-{i}"}) for i in range(30)] * 3
        results = self.run_parallel(calls)
        self.assertEqual(sum(1 for r in results if r.json()["counted"]), 30)
        self.assertEqual(self.db.get("plans", plan["id"])["views_count"], 30)
        self.assertFalse(self.client.post(url, headers=auth("seller")).json()["counted"])

    def test_parallel_saves_are_idempotent(self):
        self.profile()
        plan = self.published()
        url = f"/plans/{plan['id']}/save"
        users = [f"user{i}" for i in range(20)]
        self.run_parallel([lambda c, u=u: c.post(url, json={"on": True}, headers=auth(u)) for u in users] * 3)
        self.assertEqual(self.db.get("plans", plan["id"])["saves_count"], 20)
        self.assertEqual(len(self.db.tables["plan_saves"]), 20)
        self.run_parallel([lambda c, u=u: c.post(url, json={"on": False}, headers=auth(u)) for u in users[:5]] * 3)
        self.assertEqual(self.db.get("plans", plan["id"])["saves_count"], 15)

    def test_parallel_inquiries_count_once_per_buyer_channel_day(self):
        self.profile()
        plan = self.published()
        url = f"/plans/{plan['id']}/inquiries"
        calls = [lambda c, i=i, ch=ch: c.post(url, json={"channel": ch}, headers=auth(f"b{i}")) for i in range(8) for ch in ("call", "whatsapp")] * 3
        self.run_parallel(calls)
        self.assertEqual(self.db.get("plans", plan["id"])["inquiries_count"], 16)

    def test_parallel_downloads_stop_at_the_limit(self):
        self.profile()
        plan = self.draft()
        fid = self.client.post(f"/plans/{plan['id']}/files", files={"file": ("set.pdf", pdf_bytes(), "application/pdf")}, headers=auth("seller")).json()["id"]
        url = f"/plans/{plan['id']}/files/{fid}/link"
        results = self.run_parallel([lambda c: c.post(url, headers=auth("seller"))] * 20)
        self.assertEqual(sum(1 for r in results if r.status_code == 200), C.DOWNLOAD_LIMIT)


class RateLimitTests(Base):
    def test_per_ip_limit_applies_across_anonymous_senders(self):
        notice = {"claimant_name": "Juma Mwandishi", "contact": "+255700000000", "original_work": "Ramani yangu ya 2024 ya bungalow", "plan_ref": "RM-ABCDE", "good_faith": True, "accurate": True}
        per_ip = C.RATE_LIMITS["takedown"][1]
        codes = [self.client.post("/plan-takedown", json=notice).status_code for _ in range(per_ip + 1)]
        self.assertEqual(codes[:per_ip], [200] * per_ip)
        self.assertEqual(codes[-1], 429)

    def test_window_resets(self):
        from datetime import datetime, timedelta, timezone

        now = datetime(2026, 12, 9, 10, 0, tzinfo=timezone.utc)
        self.db.clock = lambda: now
        self.assertEqual([self.db.throttle("k", 2, 3600)[0] for _ in range(3)], [True, True, False])
        allowed, retry = self.db.throttle("k", 2, 3600)
        self.assertFalse(allowed)
        self.assertEqual(retry, 3600)
        self.db.clock = lambda: now + timedelta(hours=1)
        self.assertTrue(self.db.throttle("k", 2, 3600)[0])

    def test_falls_back_to_process_limiter_when_table_is_missing(self):
        def broken(*args):
            raise RuntimeError("relation plan_throttle does not exist")

        self.db.throttle = broken
        self.profile()
        per_user = C.RATE_LIMITS["report"][0]
        plan = self.published()
        codes = [self.client.post("/plan-reports", json={"target_type": "plan", "target_id": plan["id"], "reason": "scam"}, headers=auth("buyer")).status_code for _ in range(per_user + 1)]
        self.assertEqual(codes[-1], 429)
        self.assertEqual(codes.count(200), per_user)

    def test_limited_actions_have_limits(self):
        for action in ("upload", "plan_create", "request", "quote", "inquiry", "report", "view", "save", "chat", "attachment"):
            per_user, per_ip, window = C.RATE_LIMITS[action]
            self.assertGreater(per_ip, 0)
            self.assertGreaterEqual(per_ip, per_user)


class ChatTests(Base):
    def setUp(self):
        super().setUp()
        self.profile()
        self.plan = self.published()
        self.url = f"/plans/{self.plan['id']}/chat"

    def say(self, uid, body="Bei ya PDF ni ngapi?", peer=""):
        return self.client.post(self.url, json={"body": body, "peer_id": peer}, headers=auth(uid))

    def test_buyer_opens_a_conversation_with_the_plan_card(self):
        self.assertEqual(self.say("buyer").status_code, 200)
        thread = self.client.get(self.url, headers=auth("buyer")).json()
        self.assertEqual(thread["plan"]["title"], FULL_PLAN["title"])
        self.assertIn("cover_url", thread["plan"])
        self.assertIn("price_from", thread["plan"])
        self.assertEqual(thread["peer"]["id"], "seller")
        self.assertTrue(thread["items"][0]["mine"])
        row = self.db.tables["jengo_messages"][0]
        self.assertEqual(row["kind"], "plan_dm")
        self.assertEqual(row["thread_key"], f"plan_dm:{self.plan['id']}:buyer:seller")
        inbox = self.client.get("/plan-chats", headers=auth("seller")).json()["items"]
        self.assertEqual(inbox[0]["href"], f"/plans/{self.plan['id']}/chat?peer=buyer")
        self.assertEqual(self.client.get("/plan-chats", headers=auth("buyer")).json()["items"][0]["href"], f"/plans/{self.plan['id']}/chat")
        reply = self.say("seller", "PDF ni TSh 350,000", peer="buyer")
        self.assertEqual(reply.status_code, 200, reply.text)
        self.assertEqual(len(self.client.get(self.url, headers=auth("buyer")).json()["items"]), 2)

    def test_inquiry_counts_once_per_buyer_per_day(self):
        for _ in range(4):
            self.say("buyer")
        self.say("other")
        self.say("seller", "Karibu", peer="buyer")
        self.assertEqual(self.db.get("plans", self.plan["id"])["inquiries_count"], 2)
        self.assertEqual(self.client.post(f"/plans/{self.plan['id']}/inquiries", json={"channel": "message", "message": "Hi there"}, headers=auth("buyer")).status_code, 400)
        self.assertEqual(self.client.post(f"/plans/{self.plan['id']}/inquiries", json={"channel": "call"}, headers=auth("buyer")).status_code, 200)
        self.assertEqual(self.db.get("plans", self.plan["id"])["inquiries_count"], 3)

    def test_parallel_first_messages_count_each_buyer_once(self):
        def send(uid):
            return TestClient(self.app).post(self.url, json={"body": "Habari"}, headers=auth(uid))

        with ThreadPoolExecutor(max_workers=12) as pool:
            list(pool.map(send, [f"b{i}" for i in range(10)] * 3))
        self.assertEqual(self.db.get("plans", self.plan["id"])["inquiries_count"], 10)
        self.assertEqual(len(self.db.tables["jengo_messages"]), 30)

    def test_conversations_stay_private(self):
        self.say("buyer", "Siri yangu")
        self.assertEqual(self.client.get(self.url, headers=auth("seller")).status_code, 400)
        self.assertEqual(self.client.get(f"{self.url}?peer=stranger", headers=auth("seller")).status_code, 404)
        stranger = self.client.get(self.url, headers=auth("stranger")).json()
        self.assertEqual(stranger["items"], [])
        self.assertEqual(self.client.get("/plan-chats", headers=auth("stranger")).json()["items"], [])
        self.assertEqual(self.client.get(self.url).status_code, 401)
        draft = self.draft()
        self.assertEqual(self.client.post(f"/plans/{draft['id']}/chat", json={"body": "hi"}, headers=auth("buyer")).status_code, 404)

    def test_blocking_stops_both_directions(self):
        self.say("buyer")
        self.assertEqual(self.client.post("/plan-chat/blocks", json={"user_id": "stranger"}, headers=auth("seller")).status_code, 404)
        self.assertEqual(self.client.post("/plan-chat/blocks", json={"user_id": "buyer"}, headers=auth("seller")).status_code, 200)
        self.assertEqual(self.say("buyer").status_code, 403)
        self.assertEqual(self.say("seller", "hi", peer="buyer").status_code, 403)
        self.assertTrue(self.client.get(self.url, headers=auth("buyer")).json()["blocked"])
        self.assertTrue(self.client.get(f"{self.url}?peer=buyer", headers=auth("seller")).json()["blocked_by_me"])
        self.client.post("/plan-chat/blocks", json={"user_id": "buyer", "on": False}, headers=auth("seller"))
        self.assertEqual(self.say("buyer").status_code, 200)

    def test_report_a_person_from_a_conversation(self):
        self.say("buyer")
        ok = self.client.post("/plan-reports", json={"target_type": "user", "target_id": "buyer", "reason": "harassment", "note": "matusi"}, headers=auth("seller"))
        self.assertEqual(ok.status_code, 200, ok.text)
        self.assertEqual(self.client.post("/plan-reports", json={"target_type": "user", "target_id": "nobody", "reason": "spam"}, headers=auth("seller")).status_code, 404)

    def test_chat_is_rate_limited(self):
        per_user, _, window = C.RATE_LIMITS["chat"]
        for _ in range(per_user):
            self.db.throttle("plans:chat:u:buyer", per_user, window)
        res = self.say("buyer")
        self.assertEqual(res.status_code, 429)
        self.assertNotIn("jengo_messages", self.db.tables)


if __name__ == "__main__":
    unittest.main()
