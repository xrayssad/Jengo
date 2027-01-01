"""Local demo for Ramani: seeds in-memory data and serves the API on 127.0.0.1.

    cd backend && DEBUG=true venv/bin/python -m scripts.seed_plans [--port 8000] [--check]

It refuses to run unless DEBUG is true. It never talks to Supabase or Cloudinary:
the plans store, file storage and auth are replaced with in-memory fakes, and the
Supabase variables are pointed at an unroutable address before the app is imported.
Log in on the frontend by setting localStorage jengo_token to one of the demo tokens
printed at start (demo-buyer, demo-asha, demo-baraka, demo-admin).
"""

from __future__ import annotations

import argparse
import io

from fastapi import Request  # module level: route annotations are resolved here
import os
import sys
from datetime import date, timedelta

DEMO_USERS = {
    "demo-buyer": {"full_name": "Neema Mteja", "username": "neema", "phone": "+255700000010"},
    "demo-asha": {"full_name": "Asha Mbunifu", "username": "asha", "is_verified": True, "phone": "+255700000011"},
    "demo-baraka": {"full_name": "Baraka Fundi", "username": "baraka", "phone": "+255700000012"},
    "demo-admin": {"full_name": "Admin Jengo", "username": "admin", "role": "admin"},
    # A seller with a published plan and no designer profile, and a user with no plans.
    "demo-seller": {"full_name": "Juma Muuzaji", "username": "juma", "phone": "+255700000013"},
    "demo-new": {"full_name": "Rehema Mpya", "username": "rehema"},
}


def refuse_unless_debug() -> None:
    if str(os.environ.get("DEBUG", "")).strip().lower() not in {"1", "true", "yes", "on"}:
        sys.stderr.write("seed_plans: refused. Set DEBUG=true; this command is for local development only.\n")
        raise SystemExit(2)


def isolate_env() -> None:
    for name in ("SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL", "CLOUDINARY_URL", "CLOUDINARY_API_SECRET"):
        os.environ[name] = "http://127.0.0.1:9" if name == "SUPABASE_URL" else "local-demo"
    os.environ["PLANS_ENABLED"] = "true"


def _render(seed: int, w: int = 1200, h: int = 800) -> bytes:
    from PIL import Image, ImageDraw

    palette = [(214, 196, 160), (176, 196, 182), (200, 186, 210), (222, 205, 170), (190, 205, 220)]
    sky = palette[seed % len(palette)]
    img = Image.new("RGB", (w, h), sky)
    d = ImageDraw.Draw(img)
    d.rectangle([0, int(h * 0.72), w, h], fill=(120, 150, 100))
    left, right = int(w * 0.18), int(w * 0.82)
    top = int(h * 0.38)
    d.rectangle([left, top, right, int(h * 0.74)], fill=(245, 240, 230), outline=(80, 70, 60), width=4)
    if seed % 2:
        d.polygon([(left - 40, top), (w // 2, int(h * 0.14)), (right + 40, top)], fill=(150, 70, 50))
    else:
        d.rectangle([left - 30, top - 30, right + 30, top], fill=(90, 90, 90))
    for i in range(4):
        x = left + 60 + i * (right - left - 120) // 3
        d.rectangle([x - 40, top + 60, x + 40, top + 140], fill=(140, 180, 210), outline=(60, 60, 60), width=3)
    d.rectangle([w // 2 - 45, int(h * 0.56), w // 2 + 45, int(h * 0.74)], fill=(110, 80, 50))
    out = io.BytesIO()
    img.save(out, format="JPEG", quality=80)
    return out.getvalue()


def _sheet(w: int = 1000, h: int = 700) -> bytes:
    from PIL import Image, ImageDraw

    img = Image.new("RGB", (w, h), (255, 255, 255))
    d = ImageDraw.Draw(img)
    d.rectangle([60, 60, w - 60, h - 60], outline=(20, 20, 20), width=6)
    d.line([(w // 2, 60), (w // 2, h - 60)], fill=(20, 20, 20), width=4)
    d.line([(60, h // 2), (w // 2, h // 2)], fill=(20, 20, 20), width=4)
    d.text((90, 90), "BEDROOM 1", fill=(0, 0, 0))
    d.text((90, h // 2 + 30), "BEDROOM 2", fill=(0, 0, 0))
    d.text((w // 2 + 30, 90), "LIVING / DINING", fill=(0, 0, 0))
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


PLANS = [
    {
        "owner": "demo-asha",
        "title": "Bungalow ya kisasa, vyumba 3",
        "description": "Bungalow ya vyumba vitatu (kimoja master), sebule na jiko la wazi, stoo na baraza. Inafaa kiwanja cha 15 x 20.",
        "style": "bungalow", "floors": 1, "bedrooms": 3, "bathrooms": 2, "toilets": 1, "built_area_m2": 128,
        "footprint_w": 14, "footprint_d": 10.5, "min_plot_w": 15, "min_plot_d": 20, "roof_type": "hip",
        "foundation_type": "strip", "structure_type": "load_bearing", "ceiling_height": 3,
        "cost_low": 65000000, "cost_high": 90000000, "finish_level": "standard",
        "cost_assumptions": "Bei za vifaa Dar es Salaam 2026, ufundi wa kawaida, bila uzio.",
        "readiness": "permit_set_signed",
        "signers": {"architect_name": "Asha Mbunifu", "architect_aqrb": "AQRB-A/1043", "engineer_name": "Juma Salim", "engineer_erb": "ERB-6721"},
        "included": {"floor_plans": True, "elevations": True, "sections": True, "foundation_plan": True, "roof_plan": True, "structural": True, "boq": True},
        "formats": ["pdf", "dwg"], "sheet_size": "A2", "scale": "1:100",
        "packages": [
            {"name": "PDF ya ujenzi", "price": 450000, "license": "single_build", "formats": ["pdf"], "revisions": 1, "delivery_days": 2},
            {"name": "PDF + DWG", "price": 850000, "license": "single_build", "formats": ["pdf", "dwg"], "modifications": True, "revisions": 2, "delivery_days": 3},
        ],
        "services": {"adaptation": {"offered": True, "price_from": 150000}, "modification": {"offered": True, "quote": True}},
    },
    {
        "owner": "demo-asha",
        "title": "Maisonette ya vyumba 4 na ofisi",
        "description": "Ghorofa mbili: chini sebule, jiko, chumba cha wageni; juu vyumba vitatu na roshani. Paa la zege lililofichwa.",
        "style": "maisonette", "floors": 2, "bedrooms": 4, "bathrooms": 4, "built_area_m2": 240,
        "footprint_w": 12, "footprint_d": 11, "staff_quarters": True, "roof_type": "concealed",
        "cost_low": 180000000, "cost_high": 260000000, "finish_level": "premium",
        "readiness": "developed_design",
        "included": {"floor_plans": True, "elevations": True, "sections": True, "renders_3d": True},
        "formats": ["pdf", "images"],
        "packages": [{"name": "Seti kamili", "price": 1500000, "license": "single_build", "formats": ["pdf"], "delivery_days": 5}],
    },
    {
        "owner": "demo-baraka",
        "title": "Nyumba ndogo ya vyumba 2",
        "description": "Nyumba ya gharama nafuu ya vyumba viwili, sebule na choo cha ndani. Wazo la mwanzo, haijasainiwa.",
        "style": "gable", "floors": 1, "bedrooms": 2, "bathrooms": 1, "built_area_m2": 64,
        "footprint_w": 9, "footprint_d": 7.5, "roof_type": "gable",
        "cost_low": 28000000, "cost_high": 40000000, "finish_level": "basic",
        "readiness": "concept",
        "included": {"floor_plans": True, "elevations": True},
        "formats": ["pdf"],
        "packages": [{"name": "Mchoro wa wazo", "price": 120000, "license": "study_set", "formats": ["pdf"], "delivery_days": 1}],
    },
    {
        "owner": "demo-seller",
        "title": "Bungalow ya vyumba 3 ya kisasa",
        "description": "Bungalow ya vyumba vitatu, sebule kubwa na jiko la wazi. Wazo la mwanzo.",
        "style": "bungalow", "floors": 1, "bedrooms": 3, "bathrooms": 2, "built_area_m2": 110,
        "footprint_w": 12, "footprint_d": 9.5, "roof_type": "hip",
        "cost_low": 55000000, "cost_high": 75000000, "finish_level": "standard",
        "readiness": "concept",
        "included": {"floor_plans": True, "elevations": True},
        "formats": ["pdf"],
        "packages": [{"name": "Seti ya msingi", "price": 150000, "license": "single_build", "formats": ["pdf"], "delivery_days": 2}],
    },
]


def _sheet_jpeg() -> bytes:
    import io

    from PIL import Image

    out = io.BytesIO()
    Image.open(io.BytesIO(_sheet())).convert("RGB").save(out, format="JPEG", quality=80)
    return out.getvalue()


def seed(db, blobs, base_url: str) -> None:
    from app.plans import rules as R
    from app.plans.store import now_iso

    future = (date.today() + timedelta(days=400)).isoformat()
    for token, person in DEMO_USERS.items():
        db.people[token] = {"id": token, **person}
    db.admins.add("demo-admin")
    db.insert(
        "designer_profiles",
        {
            "id": "demo-asha", "seller_type": "architect", "display_name": "Asha Mbunifu", "firm_name": "Studio Pwani",
            "bio": "Mbunifu majengo aliyesajiliwa AQRB. Nyumba za makazi Dar es Salaam na Zanzibar tangu 2015.",
            "logo_url": "", "regions": ["Dar es Salaam", "Pwani", "Unguja"],
            "services": ["custom_plans", "plan_adaptation", "permit_processing", "visualization_3d"],
            "languages": ["sw", "en"], "price_from": 400000, "turnaround_days": 14,
            "phone": "+255700000011", "whatsapp": "+255700000011", "portfolio": [], "response_minutes": 45, "response_samples": 4,
        },
    )
    db.insert(
        "designer_profiles",
        {
            "id": "demo-baraka", "seller_type": "draftsman", "display_name": "Baraka Fundi", "firm_name": "",
            "bio": "Fundi mchoraji. Ramani za nyumba ndogo na marekebisho.", "logo_url": "",
            "regions": ["Dodoma", "Morogoro"], "services": ["custom_plans", "boq"], "languages": ["sw"],
            "price_from": 100000, "turnaround_days": 7, "phone": "+255700000012", "whatsapp": "", "portfolio": [],
        },
    )
    db.insert("designer_registrations", {"user_id": "demo-asha", "body": "AQRB", "number": "AQRB-A/1043", "holder_name": "Asha Mbunifu", "expires_on": future, "status": "verified", "submitted_at": now_iso(), "doc_key": ""})
    db.insert("designer_registrations", {"user_id": "demo-baraka", "body": "OTHER", "body_other": "VETA", "number": "VT-221", "holder_name": "Baraka Fundi", "expires_on": future, "status": "pending", "submitted_at": now_iso(), "doc_key": "demo-baraka/registrations/demo.pdf"})
    blobs.put("plan-files", "demo-baraka/registrations/demo.pdf", b"%PDF-1.4 demo", "application/pdf")

    for index, raw in enumerate(PLANS):
        owner = raw["owner"]
        body = {k: v for k, v in raw.items() if k != "owner"}
        if body.get("signers"):
            body["signers"] = {**body["signers"], "architect_valid_until": future}
        body["declarations"] = {"author": True, "not_copied": True, "no_third_party": True, "terms": True}
        clean = R.clean_plan(body)
        import uuid

        plan_id = str(uuid.uuid4())
        cover_path = f"{owner}/cover{index}.jpg"
        blobs.put("plan-previews", cover_path, _render(index), "image/jpeg")
        cover_url = blobs.public_url("plan-previews", cover_path)
        packages = clean.pop("packages", [])
        row = {
            **{k: clean.get(k) for k in clean},
            "id": plan_id, "code": R.plan_code(plan_id), "seller_id": owner, "status": "published",
            "cover_url": cover_url, "price_from": R.price_from(packages),
            "views_count": [214, 88, 31, 9][index], "saves_count": [12, 5, 1, 0][index], "inquiries_count": [7, 2, 0, 0][index],
            "published_at": now_iso(), "updated_at": now_iso(),
        }
        db.insert("plans", row)
        for pos, pkg in enumerate(packages):
            db.insert("plan_packages", {**pkg, "plan_id": plan_id, "position": pos})
        db.insert("plan_media", {"plan_id": plan_id, "seller_id": owner, "kind": "cover", "url": cover_url, "path": cover_path, "page": 0, "position": 0})
        for extra in range(2):
            path = f"{owner}/g{index}{extra}.jpg"
            blobs.put("plan-previews", path, _render(index + extra + 1), "image/jpeg")
            db.insert("plan_media", {"plan_id": plan_id, "seller_id": owner, "kind": "gallery", "url": blobs.public_url("plan-previews", path), "path": path, "page": 0, "position": 1 + extra})
        # One clean deliverable per plan, in the private bucket, so orders can be downloaded.
        sheet = io.BytesIO()
        from PIL import Image as _Image

        _Image.open(io.BytesIO(_sheet_jpeg())).convert("RGB").save(sheet, format="PDF")
        deliverable = f"{owner}/{plan_id}/ramani.pdf"
        blobs.put("plan-files", deliverable, sheet.getvalue(), "application/pdf")
        db.insert("plan_files", {"plan_id": plan_id, "seller_id": owner, "path": deliverable, "name": f"{row['code']}-ramani.pdf", "mime": "application/pdf", "size": len(sheet.getvalue()), "scan_status": "clean", "downloads": 0})
        from app.plans.files import Checked, preview_images

        for page, data in enumerate(preview_images(Checked("s.png", ".png", "image/png", _sheet()), row["code"])):
            path = f"{owner}/p{index}{page}.jpg"
            blobs.put("plan-previews", path, data, "image/jpeg")
            db.insert("plan_media", {"plan_id": plan_id, "seller_id": owner, "kind": "preview", "url": blobs.public_url("plan-previews", path), "path": path, "page": page, "position": 5 + page})

    request = db.insert(
        "plan_requests",
        {"buyer_id": "demo-buyer", "designer_id": "", "region": "Dar es Salaam", "plot_w": 15, "plot_d": 20, "plot_area": 300, "bedrooms": 3, "floors": 1,
         "budget_low": 300000, "budget_high": 900000, "style_notes": "Bungalow ya kisasa, paa la hip", "timeline": "Mwezi 1", "status": "open"},
    )
    # Private attachments: one clean sketch and one PDF still waiting for the scanner.
    sketch_key = f"requests/{request['id']}/sketch.jpg"
    blobs.put("plan-files", sketch_key, _sheet_jpeg(), "image/jpeg")
    db.insert("plan_request_files", {"request_id": request["id"], "owner_id": "demo-buyer", "path": sketch_key, "name": "mchoro_wa_kiwanja.jpg", "mime": "image/jpeg", "size": 1, "scan_status": "clean", "scan_note": "rebuilt from pixels"})
    pdf_key = f"requests/{request['id']}/hati.pdf"
    blobs.put("plan-files", pdf_key, b"%PDF-1.4\n%%EOF\n", "application/pdf")
    db.insert("plan_request_files", {"request_id": request["id"], "owner_id": "demo-buyer", "path": pdf_key, "name": "hati_ya_kiwanja.pdf", "mime": "application/pdf", "size": 1, "scan_status": "pending", "scan_note": "no scanner configured"})
    db.insert("plan_reports", {"reporter_id": "demo-buyer", "target_type": "plan", "target_id": db.select("plans", limit=1)[0]["id"], "reason": "copied_design", "note": "Inafanana na ramani niliyoiona Instagram", "status": "open", "source": "user"})


def build_app(port: int):
    isolate_env()
    from fastapi import Header, HTTPException
    from fastapi.responses import JSONResponse, Response

    import app.main as main
    from app import security
    from app.plans import store as S

    base = f"http://127.0.0.1:{port}"

    db = S.MemoryStore()
    # Same rules as real storage: public bucket by path, private bucket only through a
    # signed link that expires (MemoryFiles signs with an HMAC).
    blobs = S.MemoryFiles()
    blobs.base = f"{base}/_mock-storage"
    S.use(db, blobs)
    seed(db, blobs, base)

    def demo_user(authorization: str | None = Header(default=None)):
        token = (authorization or "").split(" ", 1)[-1].strip()
        if token not in DEMO_USERS:
            raise HTTPException(status_code=401, detail="Log in first")
        from types import SimpleNamespace

        return SimpleNamespace(id=token, email=f"{token}@demo.local", user_metadata={})

    app = main.app
    app.dependency_overrides[security.current_user] = demo_user

    def me(authorization: str | None = Header(default=None)):
        user = demo_user(authorization)
        person = DEMO_USERS[user.id]
        return {"user_id": user.id, "access_token": user.id, "full_name": person["full_name"], "username": person["username"], "role": person.get("role", "user"), "is_admin": person.get("role") == "admin", "needs_username": False, "is_verified": bool(person.get("is_verified"))}

    def serve_public(bucket: str, path: str):
        data = blobs.open_public(bucket, path)
        if data is None:
            return Response(status_code=404)
        return Response(content=data, media_type=blobs.objects[(bucket, path)][1], headers={"Cache-Control": "public, max-age=3600"})

    def serve_signed(bucket: str, path: str, request: Request):
        data = blobs.open_signed(str(request.url))
        if data is None:
            return Response(status_code=403)
        return Response(content=data, media_type=blobs.objects[(bucket, path)][1], headers={"Cache-Control": "private, no-store"})

    def empty_list():
        return []

    def empty_items():
        return {"items": []}

    def prefs_get():
        return {}

    def prefs_put():
        return {"ok": True}

    # Local stand-ins for routes that would otherwise read the production database.
    stubs = [
        ("/auth/me", me, ["GET"]),
        ("/auth/preferences", prefs_get, ["GET"]),
        ("/auth/preferences", prefs_put, ["PUT"]),
        ("/listings", empty_list, ["GET"]),
        ("/listings/trending", empty_items, ["GET"]),
        ("/inbox", empty_items, ["GET"]),
        ("/jobs", empty_items, ["GET"]),
        ("/reels", empty_items, ["GET"]),
        ("/sellers/top", empty_items, ["GET"]),
        ("/_mock-storage/public/{bucket}/{path:path}", serve_public, ["GET"]),
        ("/_mock-storage/signed/{bucket}/{path:path}", serve_signed, ["GET"]),
    ]
    for path, fn, methods in reversed(stubs):
        app.router.add_api_route(path, fn, methods=methods)
        app.router.routes.insert(0, app.router.routes.pop())

    @app.exception_handler(Exception)
    async def no_prod(request, exc):  # pragma: no cover - demo only
        return JSONResponse(status_code=503, content={"detail": "Not available in the local demo"})

    return app


def main() -> None:
    refuse_unless_debug()
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--check", action="store_true", help="seed, print counts and exit")
    args = parser.parse_args()
    app = build_app(args.port)
    from app.plans import store as S

    counts = {t: len(rows) for t, rows in S.store().tables.items()}
    print("seed_plans: in-memory data", counts)
    print("seed_plans: demo tokens", ", ".join(DEMO_USERS))
    if args.check:
        return
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
