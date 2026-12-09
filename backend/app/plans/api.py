"""HTTP routes for Ramani. Every route answers 404 while PLANS_ENABLED is off."""

from __future__ import annotations

import logging
import uuid
from datetime import date

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Request, UploadFile

from app.plans import config as C
from app.plans import files as F
from app.plans import rules as R
from app.plans.store import files, now_iso, store
from app.security import current_user, limiter

log = logging.getLogger("jengo.plans")


def require_enabled():
    if not C.plans_enabled():
        raise HTTPException(status_code=404, detail="Not found")


router = APIRouter(dependencies=[Depends(require_enabled)], tags=["plans"])


# ---------------------------------------------------------------- helpers


def _bad(exc: R.Invalid):
    raise HTTPException(status_code=400, detail=exc.message)


def _optional_user(request: Request):
    header = request.headers.get("authorization") or ""
    if not header.lower().startswith("bearer "):
        return None
    try:
        resolver = request.app.dependency_overrides.get(current_user, current_user)
        return resolver(authorization=header)
    except HTTPException:
        return None


def _admin(user=Depends(current_user)):
    if not store().is_admin(user.id):
        raise HTTPException(status_code=403, detail="Admins only")
    return user


def _audit(actor: str | None, action: str, target_type: str, target_id: str, note: str = "") -> None:
    try:
        store().insert(
            "plan_audit",
            {"actor_id": actor, "action": action, "target_type": target_type, "target_id": target_id, "note": note[:300]},
        )
    except Exception:
        log.warning("plan audit write failed action=%s", action)


def _client_key(request: Request, user) -> str:
    if user is not None:
        return f"u:{user.id}"
    device = (request.headers.get("x-device-id") or "")[:64]
    host = request.client.host if request.client else "anon"
    return f"d:{device or host}"


def _registrations(user_ids: list[str]) -> dict[str, dict]:
    """Latest registration per user."""
    if not user_ids:
        return {}
    rows = store().select("designer_registrations", within=("user_id", user_ids), order="submitted_at", desc=True, limit=1000)
    out: dict[str, dict] = {}
    for row in rows:
        uid = str(row.get("user_id"))
        current = out.get(uid)
        if current is None or (row.get("status") == "verified" and current.get("status") != "verified"):
            out[uid] = row
    return out


def seller_verified(user_id: str) -> bool:
    return R.registration_state(_registrations([user_id]).get(user_id)) == "verified"


def _designer(user_id: str) -> dict | None:
    return store().get("designer_profiles", user_id)


def _public_registration(row: dict | None) -> dict | None:
    if not row:
        return None
    state = R.registration_state(row)
    return {
        "body": row.get("body"),
        "body_other": row.get("body_other") or "",
        "number": row.get("number") if state in {"verified", "expired"} else "",
        "expires_on": row.get("expires_on"),
        "status": state,
    }


def _seller_card(user_id: str, profile: dict | None, person: dict | None, reg: dict | None) -> dict:
    p = profile or {}
    person = person or {}
    return {
        "id": user_id,
        "name": p.get("display_name") or person.get("full_name") or person.get("username") or "",
        "firm_name": p.get("firm_name") or "",
        "seller_type": p.get("seller_type") or "",
        "logo_url": p.get("logo_url") or person.get("avatar_url") or "",
        "regions": p.get("regions") or [],
        "verified": R.registration_state(reg) == "verified",
        "blue_tick": bool(person.get("is_verified")),
        "response": R.response_badge(p.get("response_minutes")),
    }


def _sellers(user_ids: list[str]) -> dict[str, dict]:
    ids = sorted({u for u in user_ids if u})
    if not ids:
        return {}
    profiles = {str(r.get("id")): r for r in store().select("designer_profiles", within=("id", ids), limit=1000)}
    people = store().profiles(ids)
    regs = _registrations(ids)
    return {uid: _seller_card(uid, profiles.get(uid), people.get(uid), regs.get(uid)) for uid in ids}


def _packages(plan_ids: list[str]) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = {pid: [] for pid in plan_ids}
    if not plan_ids:
        return out
    for row in store().select("plan_packages", within=("plan_id", plan_ids), order="position", desc=False, limit=2000):
        out.setdefault(str(row.get("plan_id")), []).append(
            {
                "id": row.get("id"),
                "name": row.get("name"),
                "price": row.get("price"),
                "license": row.get("license"),
                "formats": row.get("formats") or [],
                "modifications": bool(row.get("modifications")),
                "revisions": row.get("revisions") or 0,
                "delivery_days": row.get("delivery_days") or 0,
            }
        )
    return out


def _media(plan_id: str) -> list[dict]:
    rows = store().select("plan_media", {"plan_id": plan_id}, order="position", desc=False, limit=200)
    return [{"id": r.get("id"), "kind": r.get("kind"), "url": r.get("url"), "page": r.get("page") or 0} for r in rows]


PLAN_COLUMNS = (
    "id", "code", "status", "title", "description", "style", "readiness", "floors", "bedrooms", "bathrooms",
    "toilets", "built_area_m2", "footprint_w", "footprint_d", "min_plot_w", "min_plot_d", "min_plot_area",
    "ceiling_height", "cost_low", "cost_high", "price_from", "cover_url", "views_count", "saves_count",
    "inquiries_count", "created_at", "updated_at", "published_at",
)


def public_plan(row: dict, packages: list[dict], seller: dict | None, *, media: list[dict] | None = None, owner_view: bool = False) -> dict:
    item = {key: row.get(key) for key in PLAN_COLUMNS}
    attrs = dict(row.get("attributes") or {})
    declarations = dict(attrs.get("declarations") or {})
    attrs["declarations"] = {"copyright_reg": declarations.get("copyright_reg", "")}
    if owner_view:
        attrs["declarations"] = declarations
    item["attributes"] = attrs
    item["packages"] = packages
    item["seller_id"] = row.get("seller_id")
    item["seller"] = seller
    item["seller_verified"] = bool(seller and seller.get("verified"))
    item["seller_regions"] = (seller or {}).get("regions") or []
    item["concept_label"] = row.get("readiness") == "concept"
    if media is not None:
        item["media"] = media
    return item


def _plan_or_404(plan_id: str) -> dict:
    row = store().get("plans", plan_id)
    if not row or row.get("status") == "removed" and row.get("removed_by") == "owner":
        raise HTTPException(status_code=404, detail="Plan not found")
    return row


def _own_plan(plan_id: str, user) -> dict:
    row = _plan_or_404(plan_id)
    if str(row.get("seller_id")) != str(user.id):
        raise HTTPException(status_code=404, detail="Plan not found")
    if row.get("status") == "removed":
        raise HTTPException(status_code=403, detail="This plan was removed by Jengo")
    return row


def _not_on_hold(row: dict) -> None:
    if row.get("removed_by") == "admin":
        raise HTTPException(status_code=403, detail="Jengo paused this plan for review")


def _plan_row(clean: dict) -> dict:
    keys = (
        "title", "description", "style", "readiness", "floors", "bedrooms", "bathrooms", "toilets",
        "built_area_m2", "footprint_w", "footprint_d", "min_plot_w", "min_plot_d", "min_plot_area",
        "ceiling_height", "cost_low", "cost_high", "attributes",
    )
    return {key: clean.get(key) for key in keys}


def _save_packages(plan_id: str, packages: list[dict]) -> list[dict]:
    store().delete("plan_packages", {"plan_id": plan_id})
    for index, pkg in enumerate(packages):
        row = {key: pkg[key] for key in ("name", "price", "license", "formats", "modifications", "revisions", "delivery_days")}
        store().insert("plan_packages", {**row, "plan_id": plan_id, "position": index})
    return _packages([plan_id])[plan_id]


def _published() -> list[dict]:
    return store().select("plans", {"status": "published"}, order="published_at", desc=True, limit=1000)


def _decorate(rows: list[dict]) -> list[dict]:
    ids = [str(r.get("id")) for r in rows]
    packages = _packages(ids)
    sellers = _sellers([str(r.get("seller_id")) for r in rows])
    return [public_plan(r, packages.get(str(r.get("id")), []), sellers.get(str(r.get("seller_id")))) for r in rows]


# ---------------------------------------------------------------- browse


@router.get("/plans")
def list_plans(request: Request, q: str = "", sort: str = "newest", limit: int = 30, offset: int = 0):
    params = dict(request.query_params)
    filters = R.parse_filters(params)
    items = [p for p in _decorate(_published()) if R.matches_filters(p, filters) and R.matches_query(p, q)]
    items = R.sort_plans(items, sort if sort in R.SORTS else "newest")
    limit = max(1, min(int(limit or 30), 60))
    offset = max(0, int(offset or 0))
    return {"items": items[offset : offset + limit], "total": len(items)}


@router.get("/plans/for-plot")
def plans_for_plot(plot_w: float, plot_d: float, limit: int = 6):
    out = []
    for plan in _decorate(_published()):
        fit = R.plot_fit(
            plot_w,
            plot_d,
            footprint_w=plan.get("footprint_w"),
            footprint_d=plan.get("footprint_d"),
            min_plot_w=plan.get("min_plot_w"),
            min_plot_d=plan.get("min_plot_d"),
        )
        if fit["verdict"] in {"fits", "tight"}:
            out.append({**plan, "fit": fit["verdict"]})
    out.sort(key=lambda p: (p["fit"] != "fits", -(p.get("views_count") or 0)))
    return {"items": out[: max(1, min(limit, 12))]}


@router.get("/plans/mine")
def my_plans(user=Depends(current_user)):
    rows = [r for r in store().select("plans", {"seller_id": user.id}, order="updated_at", desc=True, limit=200) if r.get("removed_by") != "owner"]
    ids = [str(r.get("id")) for r in rows]
    packages = _packages(ids)
    me = _sellers([user.id]).get(user.id)
    return {"items": [public_plan(r, packages.get(str(r.get("id")), []), me, owner_view=True) for r in rows]}


@router.get("/plans/{plan_id}")
def get_plan(plan_id: str, request: Request):
    row = _plan_or_404(plan_id)
    user = _optional_user(request)
    owner = bool(user and str(user.id) == str(row.get("seller_id")))
    admin = bool(user and store().is_admin(user.id))
    if row.get("status") != "published" and not owner and not admin:
        raise HTTPException(status_code=404, detail="Plan not found")
    seller = _sellers([str(row.get("seller_id"))]).get(str(row.get("seller_id")))
    item = public_plan(row, _packages([plan_id])[plan_id], seller, media=_media(plan_id), owner_view=owner)
    if user:
        item["saved"] = bool(store().select("plan_saves", {"plan_id": plan_id, "user_id": user.id}, limit=1))
    item["is_owner"] = owner
    return item


@router.get("/plans/{plan_id}/fit")
def plan_fit(plan_id: str, plot_w: float, plot_d: float, front: float | None = None, rear: float | None = None, side: float | None = None):
    row = _plan_or_404(plan_id)
    return R.plot_fit(
        plot_w,
        plot_d,
        footprint_w=row.get("footprint_w"),
        footprint_d=row.get("footprint_d"),
        min_plot_w=row.get("min_plot_w"),
        min_plot_d=row.get("min_plot_d"),
        setbacks={"front": front, "rear": rear, "side": side},
    )


@router.post("/plans/{plan_id}/view")
def view_plan(plan_id: str, request: Request):
    row = _plan_or_404(plan_id)
    if row.get("status") != "published":
        return {"counted": False, "views_count": row.get("views_count") or 0}
    user = _optional_user(request)
    if user and str(user.id) == str(row.get("seller_id")):
        return {"counted": False, "views_count": row.get("views_count") or 0}
    key = f"plan-view:{plan_id}:{_client_key(request, user)}"
    try:
        limiter.check(key, 1, 30 * 60)
    except HTTPException:
        return {"counted": False, "views_count": row.get("views_count") or 0}
    return {"counted": True, "views_count": store().bump("plans", plan_id, "views_count")}


@router.post("/plans/{plan_id}/save")
def save_plan(plan_id: str, payload: dict = Body(default={}), user=Depends(current_user)):
    row = _plan_or_404(plan_id)
    if row.get("status") != "published":
        raise HTTPException(status_code=404, detail="Plan not found")
    on = payload.get("on") is not False
    existing = store().select("plan_saves", {"plan_id": plan_id, "user_id": user.id}, limit=1)
    if on and not existing:
        store().insert("plan_saves", {"plan_id": plan_id, "user_id": user.id})
        count = store().bump("plans", plan_id, "saves_count")
    elif not on and existing:
        store().delete("plan_saves", {"plan_id": plan_id, "user_id": user.id})
        count = store().bump("plans", plan_id, "saves_count", -1)
    else:
        count = row.get("saves_count") or 0
    return {"saved": on, "saves_count": count}


@router.post("/plans/{plan_id}/inquiries")
def inquire(plan_id: str, payload: dict = Body(...), user=Depends(current_user)):
    row = _plan_or_404(plan_id)
    if row.get("status") != "published":
        raise HTTPException(status_code=404, detail="Plan not found")
    if str(row.get("seller_id")) == str(user.id):
        raise HTTPException(status_code=400, detail="This is your plan")
    limiter.check(f"plan-inquiry:{user.id}", C.INQUIRIES_PER_HOUR, 3600)
    channel = R.choice(payload.get("channel"), {"call", "whatsapp", "message"}) or "message"
    message = R.text(payload.get("message"), 1000)
    if channel == "message" and len(message) < 3:
        raise HTTPException(status_code=400, detail="Write a message")
    store().insert(
        "plan_inquiries",
        {"plan_id": plan_id, "seller_id": row.get("seller_id"), "buyer_id": user.id, "channel": channel, "message": message, "status": "new"},
    )
    count = store().bump("plans", plan_id, "inquiries_count")
    profile = _designer(str(row.get("seller_id"))) or {}
    return {"ok": True, "inquiries_count": count, "phone": profile.get("phone") or "", "whatsapp": profile.get("whatsapp") or ""}


# ---------------------------------------------------------------- seller


def _require_profile(user) -> dict:
    profile = _designer(user.id)
    if not profile:
        raise HTTPException(status_code=400, detail="Create your designer profile first")
    return profile


@router.post("/plans")
def create_plan(payload: dict = Body(default={}), user=Depends(current_user)):
    _require_profile(user)
    limiter.check(f"plan-create:{user.id}", 20, 3600)
    try:
        clean = R.clean_plan(payload)
    except R.Invalid as exc:
        _bad(exc)
    if not R.readiness_allowed(clean["readiness"], seller_verified(user.id)):
        raise HTTPException(status_code=400, detail="Only verified designers can list signed or developed plans")
    plan_id = str(uuid.uuid4())
    row = {
        **_plan_row(clean),
        "id": plan_id,
        "code": R.plan_code(plan_id),
        "seller_id": user.id,
        "status": "draft",
        "views_count": 0,
        "saves_count": 0,
        "inquiries_count": 0,
        "updated_at": now_iso(),
    }
    saved = store().insert("plans", row)
    packages = _save_packages(plan_id, clean.get("packages") or [])
    if packages:
        saved = store().update("plans", plan_id, {"price_from": R.price_from(packages)}) or saved
    return public_plan(saved, packages, _sellers([user.id]).get(user.id), media=[], owner_view=True)


@router.patch("/plans/{plan_id}")
def update_plan(plan_id: str, payload: dict = Body(...), user=Depends(current_user)):
    row = _own_plan(plan_id, user)
    merged = {**{k: row.get(k) for k in PLAN_COLUMNS}, **(row.get("attributes") or {}), **payload}
    if "packages" not in payload:
        merged["packages"] = _packages([plan_id])[plan_id]
    try:
        clean = R.clean_plan(merged)
    except R.Invalid as exc:
        _bad(exc)
    verified = seller_verified(user.id)
    if not R.readiness_allowed(clean["readiness"], verified):
        raise HTTPException(status_code=400, detail="Only verified designers can list signed or developed plans")
    packages = clean.get("packages") or []
    if row.get("status") == "published":
        problems = R.publish_problems(clean, packages, seller_verified=verified, has_cover=bool(row.get("cover_url")))
        if problems:
            raise HTTPException(status_code=400, detail="incomplete:" + ",".join(problems))
    patch = {**_plan_row(clean), "updated_at": now_iso(), "price_from": R.price_from(packages)}
    store().update("plans", plan_id, patch)
    saved_packages = _save_packages(plan_id, packages)
    fresh = store().get("plans", plan_id) or row
    return public_plan(fresh, saved_packages, _sellers([user.id]).get(user.id), media=_media(plan_id), owner_view=True)


@router.get("/plans/{plan_id}/problems")
def plan_problems(plan_id: str, user=Depends(current_user)):
    row = _own_plan(plan_id, user)
    packages = _packages([plan_id])[plan_id]
    return {"problems": R.publish_problems(row, packages, seller_verified=seller_verified(user.id), has_cover=bool(row.get("cover_url")))}


@router.post("/plans/{plan_id}/publish")
def publish_plan(plan_id: str, user=Depends(current_user)):
    row = _own_plan(plan_id, user)
    _not_on_hold(row)
    packages = _packages([plan_id])[plan_id]
    problems = R.publish_problems(row, packages, seller_verified=seller_verified(user.id), has_cover=bool(row.get("cover_url")))
    if problems:
        raise HTTPException(status_code=400, detail="incomplete:" + ",".join(problems))
    patch = {"status": "published", "updated_at": now_iso()}
    if not row.get("published_at"):
        patch["published_at"] = now_iso()
    store().update("plans", plan_id, patch)
    _audit(user.id, "publish", "plan", plan_id)
    return {"ok": True, "status": "published"}


@router.post("/plans/{plan_id}/status")
def set_plan_status(plan_id: str, payload: dict = Body(...), user=Depends(current_user)):
    _own_plan(plan_id, user)
    status = R.choice(payload.get("status"), {"paused", "draft"})
    if not status:
        raise HTTPException(status_code=400, detail="Choose paused or draft. Publish uses its own step")
    store().update("plans", plan_id, {"status": status, "updated_at": now_iso()})
    return {"ok": True, "status": status}


@router.delete("/plans/{plan_id}")
def delete_plan(plan_id: str, user=Depends(current_user)):
    row = _own_plan(plan_id, user)
    store().update("plans", plan_id, {"status": "removed", "removed_by": "owner", "updated_at": now_iso()})
    for media in store().select("plan_media", {"plan_id": plan_id}, limit=500):
        if media.get("path"):
            files().remove(C.PUBLIC_BUCKET, media["path"])
        if media.get("source_key"):
            files().remove(C.PRIVATE_BUCKET, media["source_key"])
    store().delete("plan_media", {"plan_id": plan_id})
    _audit(user.id, "delete", "plan", str(row.get("id")))
    return {"ok": True}


def _read_upload(file: UploadFile, purpose: str) -> F.Checked:
    data = file.file.read(F.LIMITS[purpose] + 1)
    try:
        return F.check_upload(file.filename or "file", file.content_type or "", data, purpose)
    except R.Invalid as exc:
        _bad(exc)


def _put_public(user_id: str, data: bytes) -> tuple[str, str]:
    path = f"{user_id}/{uuid.uuid4().hex}.jpg"
    files().put(C.PUBLIC_BUCKET, path, data, "image/jpeg")
    return path, files().public_url(C.PUBLIC_BUCKET, path)


@router.post("/plans/{plan_id}/media")
def upload_media(plan_id: str, kind: str = Form(...), file: UploadFile = File(...), user=Depends(current_user)):
    row = _own_plan(plan_id, user)
    if kind not in C.MEDIA_KINDS:
        raise HTTPException(status_code=400, detail="Unknown media kind")
    limiter.check(f"plan-upload:{user.id}", C.UPLOADS_PER_HOUR, 3600, "Too many uploads. Try again later")
    existing = store().select("plan_media", {"plan_id": plan_id}, limit=500)
    if len([m for m in existing if m.get("kind") != "cover"]) >= C.MAX_GALLERY and kind != "cover":
        raise HTTPException(status_code=400, detail="This plan has the most pictures allowed")
    checked = _read_upload(file, "preview" if kind == "preview" else "image")
    code = str(row.get("code") or "")
    try:
        if kind == "preview":
            images = F.preview_images(checked, code)
        else:
            images = [F.public_image(checked)]
    except R.Invalid as exc:
        _bad(exc)
    source_key = ""
    if kind == "preview":
        source_key = f"{user.id}/sources/{uuid.uuid4().hex}{checked.ext}"
        files().put(C.PRIVATE_BUCKET, source_key, checked.data, checked.mime)
    position = len(existing)
    added = []
    for page, data in enumerate(images):
        path, url = _put_public(user.id, data)
        media = {
            "plan_id": plan_id,
            "seller_id": user.id,
            "kind": kind,
            "url": url,
            "path": path,
            "page": page,
            "position": position + page,
            "source_key": source_key if page == 0 else "",
        }
        if kind == "preview" and C.duplicate_check_enabled():
            media["hash"] = F.average_hash(data)
        added.append(store().insert("plan_media", media))
    if kind == "cover":
        for old in existing:
            if old.get("kind") == "cover":
                files().remove(C.PUBLIC_BUCKET, old.get("path") or "")
                store().delete("plan_media", {"id": old.get("id")})
        store().update("plans", plan_id, {"cover_url": added[0]["url"], "updated_at": now_iso()})
    if kind == "preview" and C.duplicate_check_enabled():
        _flag_duplicates(plan_id, user.id, added)
    _audit(user.id, f"upload_{kind}", "plan", plan_id, f"pages={len(added)}")
    return {"items": [{"id": m.get("id"), "kind": m.get("kind"), "url": m.get("url"), "page": m.get("page")} for m in added]}


def _flag_duplicates(plan_id: str, seller_id: str, added: list[dict]) -> None:
    others = [m for m in store().select("plan_media", {"kind": "preview"}, limit=5000) if m.get("hash") and m.get("seller_id") != seller_id]
    for mine in added:
        for other in others:
            if F.hash_distance(str(mine.get("hash")), str(other.get("hash"))) <= 6:
                store().insert(
                    "plan_reports",
                    {
                        "reporter_id": None,
                        "target_type": "plan",
                        "target_id": plan_id,
                        "reason": "copied_design",
                        "note": f"Automatic: preview looks like plan {other.get('plan_id')}",
                        "status": "open",
                        "source": "duplicate_check",
                    },
                )
                return


@router.delete("/plans/{plan_id}/media/{media_id}")
def delete_media(plan_id: str, media_id: str, user=Depends(current_user)):
    row = _own_plan(plan_id, user)
    found = store().select("plan_media", {"id": media_id, "plan_id": plan_id}, limit=1)
    if not found:
        raise HTTPException(status_code=404, detail="Picture not found")
    media = found[0]
    files().remove(C.PUBLIC_BUCKET, media.get("path") or "")
    if media.get("source_key"):
        files().remove(C.PRIVATE_BUCKET, media["source_key"])
    store().delete("plan_media", {"id": media_id})
    if media.get("kind") == "cover" and row.get("cover_url") == media.get("url"):
        store().update("plans", plan_id, {"cover_url": None})
    return {"ok": True}


@router.post("/plans/{plan_id}/files")
def upload_deliverable(plan_id: str, file: UploadFile = File(...), user=Depends(current_user)):
    _own_plan(plan_id, user)
    limiter.check(f"plan-upload:{user.id}", C.UPLOADS_PER_HOUR, 3600, "Too many uploads. Try again later")
    checked = _read_upload(file, "deliverable")
    key = f"{user.id}/deliverables/{plan_id}/{uuid.uuid4().hex}{checked.ext}"
    files().put(C.PRIVATE_BUCKET, key, checked.data, checked.mime)
    saved = store().insert(
        "plan_files",
        {"plan_id": plan_id, "seller_id": user.id, "path": key, "name": checked.name, "size": len(checked.data), "downloads": 0},
    )
    _audit(user.id, "upload_deliverable", "plan", plan_id, f"bytes={len(checked.data)}")
    return {"id": saved.get("id"), "name": checked.name, "size": len(checked.data)}


@router.get("/plans/{plan_id}/files")
def list_deliverables(plan_id: str, user=Depends(current_user)):
    _own_plan(plan_id, user)
    rows = store().select("plan_files", {"plan_id": plan_id}, order="created_at", desc=False, limit=50)
    return {"items": [{"id": r.get("id"), "name": r.get("name"), "size": r.get("size"), "downloads": r.get("downloads") or 0} for r in rows]}


@router.post("/plans/{plan_id}/files/{file_id}/link")
def deliverable_link(plan_id: str, file_id: str, user=Depends(current_user)):
    """Owner check of their own upload. Buyers get links in Phase B (orders)."""
    _own_plan(plan_id, user)
    found = store().select("plan_files", {"id": file_id, "plan_id": plan_id}, limit=1)
    if not found:
        raise HTTPException(status_code=404, detail="File not found")
    row = found[0]
    used = int(row.get("downloads") or 0)
    if used >= C.DOWNLOAD_LIMIT:
        raise HTTPException(status_code=429, detail="Download limit reached")
    url = files().sign(C.PRIVATE_BUCKET, str(row.get("path")), C.SIGNED_URL_SECONDS)
    if not url:
        raise HTTPException(status_code=404, detail="File not found")
    store().update("plan_files", file_id, {"downloads": used + 1})
    _audit(user.id, "download", "plan_file", file_id)
    return {"url": url, "expires_in": C.SIGNED_URL_SECONDS, "remaining": C.DOWNLOAD_LIMIT - used - 1}


@router.get("/plans-dashboard")
def dashboard(user=Depends(current_user)):
    plans = [r for r in store().select("plans", {"seller_id": user.id}, limit=200) if r.get("removed_by") != "owner"]
    inquiries = store().select("plan_inquiries", {"seller_id": user.id}, order="created_at", desc=True, limit=100)
    titles = {str(p.get("id")): p.get("title") for p in plans}
    buyers = store().profiles([str(i.get("buyer_id")) for i in inquiries])
    profile = _designer(user.id) or {}
    return {
        "totals": {
            "plans": len(plans),
            "published": len([p for p in plans if p.get("status") == "published"]),
            "views": sum(int(p.get("views_count") or 0) for p in plans),
            "saves": sum(int(p.get("saves_count") or 0) for p in plans),
            "inquiries": sum(int(p.get("inquiries_count") or 0) for p in plans),
        },
        "response_minutes": profile.get("response_minutes"),
        "response": R.response_badge(profile.get("response_minutes")),
        "inquiries": [
            {
                "id": i.get("id"),
                "plan_id": i.get("plan_id"),
                "plan_title": titles.get(str(i.get("plan_id")), ""),
                "channel": i.get("channel"),
                "message": i.get("message"),
                "buyer_name": (buyers.get(str(i.get("buyer_id"))) or {}).get("full_name") or "",
                "buyer_phone": (buyers.get(str(i.get("buyer_id"))) or {}).get("phone") or "",
                "created_at": i.get("created_at"),
            }
            for i in inquiries
        ],
    }


# ---------------------------------------------------------------- designers


def public_designer(profile: dict, person: dict | None, reg: dict | None, *, plans: list[dict] | None = None) -> dict:
    card = _seller_card(str(profile.get("id")), profile, person, reg)
    out = {
        **card,
        "bio": profile.get("bio") or "",
        "services": profile.get("services") or [],
        "languages": profile.get("languages") or [],
        "price_from": profile.get("price_from"),
        "turnaround_days": profile.get("turnaround_days"),
        "portfolio": profile.get("portfolio") or [],
        "phone": profile.get("phone") or "",
        "whatsapp": profile.get("whatsapp") or "",
        "registration": _public_registration(reg),
        "created_at": profile.get("created_at"),
    }
    if plans is not None:
        out["plans"] = plans
    return out


@router.get("/designers")
def list_designers(region: str = "", service: str = "", seller_type: str = "", verified: bool = False, q: str = ""):
    rows = store().select("designer_profiles", order="created_at", desc=True, limit=500)
    ids = [str(r.get("id")) for r in rows]
    people = store().profiles(ids)
    regs = _registrations(ids)
    out = []
    needle = R._fold(q)
    for row in rows:
        uid = str(row.get("id"))
        if row.get("hidden"):
            continue
        if region and region not in (row.get("regions") or []):
            continue
        if service and service not in (row.get("services") or []):
            continue
        if seller_type and row.get("seller_type") != seller_type:
            continue
        if verified and R.registration_state(regs.get(uid)) != "verified":
            continue
        if needle and needle not in R._fold(f"{row.get('display_name')} {row.get('firm_name')} {row.get('bio')}"):
            continue
        out.append(public_designer(row, people.get(uid), regs.get(uid)))
    out.sort(key=lambda d: (not d["verified"], not d["blue_tick"]))
    return {"items": out}


@router.get("/designers/me")
def my_designer(user=Depends(current_user)):
    profile = _designer(user.id)
    regs = store().select("designer_registrations", {"user_id": user.id}, order="submitted_at", desc=True, limit=10)
    reg_items = [
        {
            "id": r.get("id"),
            "body": r.get("body"),
            "body_other": r.get("body_other") or "",
            "number": r.get("number"),
            "expires_on": r.get("expires_on"),
            "status": R.registration_state(r),
            "reviewer_note": r.get("reviewer_note") if r.get("status") == "rejected" else "",
            "submitted_at": r.get("submitted_at"),
        }
        for r in regs
    ]
    if not profile:
        return {"profile": None, "registrations": reg_items, "verified": False}
    person = store().profiles([user.id]).get(user.id)
    latest = _registrations([user.id]).get(user.id)
    return {"profile": public_designer(profile, person, latest), "registrations": reg_items, "verified": R.registration_state(latest) == "verified"}


@router.put("/designers/me")
def save_designer(payload: dict = Body(...), user=Depends(current_user)):
    try:
        clean = R.clean_profile(payload)
    except R.Invalid as exc:
        _bad(exc)
    existing = _designer(user.id)
    if existing:
        store().update("designer_profiles", user.id, {**clean, "updated_at": now_iso()})
    else:
        store().insert("designer_profiles", {**clean, "id": user.id, "updated_at": now_iso()})
    return my_designer(user)


@router.post("/designers/me/image")
def designer_image(file: UploadFile = File(...), user=Depends(current_user)):
    limiter.check(f"plan-upload:{user.id}", C.UPLOADS_PER_HOUR, 3600, "Too many uploads. Try again later")
    checked = _read_upload(file, "image")
    try:
        data = F.public_image(checked, 1400)
    except R.Invalid as exc:
        _bad(exc)
    _, url = _put_public(user.id, data)
    _audit(user.id, "upload_profile_image", "designer", user.id)
    return {"url": url}


@router.post("/designers/me/registrations")
def submit_registration(
    body: str = Form(...),
    number: str = Form(...),
    expires_on: str = Form(...),
    holder_name: str = Form(""),
    body_other: str = Form(""),
    file: UploadFile = File(...),
    user=Depends(current_user),
):
    _require_profile(user)
    limiter.check(f"plan-reg:{user.id}", 5, 24 * 3600, "Too many submissions today")
    try:
        clean = R.clean_registration({"body": body, "number": number, "expires_on": expires_on, "holder_name": holder_name, "body_other": body_other})
    except R.Invalid as exc:
        _bad(exc)
    if clean["expires_on"] < date.today().isoformat():
        raise HTTPException(status_code=400, detail="This registration has expired")
    pending = store().select("designer_registrations", {"user_id": user.id, "status": "pending"}, limit=1)
    if pending:
        raise HTTPException(status_code=400, detail="A registration is already waiting for review")
    checked = _read_upload(file, "document")
    key = f"{user.id}/registrations/{uuid.uuid4().hex}{checked.ext}"
    files().put(C.PRIVATE_BUCKET, key, checked.data, checked.mime)
    saved = store().insert(
        "designer_registrations",
        {**clean, "user_id": user.id, "doc_key": key, "status": "pending", "submitted_at": now_iso()},
    )
    _audit(user.id, "registration_submitted", "registration", str(saved.get("id")))
    return {"id": saved.get("id"), "status": "pending"}


@router.get("/designers/{designer_id}")
def get_designer(designer_id: str):
    profile = _designer(designer_id)
    if not profile or profile.get("hidden"):
        raise HTTPException(status_code=404, detail="Designer not found")
    person = store().profiles([designer_id]).get(designer_id)
    reg = _registrations([designer_id]).get(designer_id)
    plans = _decorate([r for r in _published() if str(r.get("seller_id")) == designer_id])
    return public_designer(profile, person, reg, plans=plans)


# ---------------------------------------------------------------- custom requests


def _public_request(row: dict, *, quotes: list[dict] | None = None, mine: dict | None = None) -> dict:
    item = {
        key: row.get(key)
        for key in (
            "id", "region", "plot_w", "plot_d", "plot_area", "bedrooms", "floors", "budget_low", "budget_high",
            "style_notes", "timeline", "sketch_url", "designer_id", "status", "created_at",
        )
    }
    if quotes is not None:
        item["quotes"] = quotes
    if mine is not None:
        item["my_quote"] = mine
    return item


def _quotes_for(request_id: str, *, reveal: bool) -> list[dict]:
    rows = store().select("plan_quotes", {"request_id": request_id}, order="created_at", desc=False, limit=100)
    sellers = _sellers([str(r.get("designer_id")) for r in rows])
    out = []
    for r in rows:
        if r.get("status") == "withdrawn":
            continue
        designer = sellers.get(str(r.get("designer_id"))) or {}
        item = {
            "id": r.get("id"),
            "price": r.get("price"),
            "days": r.get("days"),
            "message": r.get("message"),
            "status": r.get("status"),
            "created_at": r.get("created_at"),
            "designer": designer,
        }
        if reveal and r.get("status") == "accepted":
            profile = _designer(str(r.get("designer_id"))) or {}
            item["phone"] = profile.get("phone") or ""
            item["whatsapp"] = profile.get("whatsapp") or ""
        out.append(item)
    return out


@router.post("/plan-requests")
def create_request(payload: dict = Body(...), user=Depends(current_user)):
    limiter.check(f"plan-request:{user.id}", C.REQUESTS_PER_DAY, 24 * 3600, "Too many requests today")
    try:
        clean = R.clean_request(payload)
    except R.Invalid as exc:
        _bad(exc)
    if clean["designer_id"]:
        if clean["designer_id"] == user.id or not _designer(clean["designer_id"]):
            raise HTTPException(status_code=400, detail="Choose another designer")
    saved = store().insert("plan_requests", {**clean, "buyer_id": user.id, "status": "open"})
    matched = [p for p in store().select("designer_profiles", limit=1000) if str(p.get("id")) != user.id and R.designer_matches_request({**p, "user_id": p.get("id")}, saved)]
    return {**_public_request(saved, quotes=[]), "matched": len(matched)}


@router.get("/plan-requests/mine")
def my_requests(user=Depends(current_user)):
    rows = store().select("plan_requests", {"buyer_id": user.id}, order="created_at", desc=True, limit=50)
    return {"items": [_public_request(r, quotes=_quotes_for(str(r.get("id")), reveal=True)) for r in rows]}


@router.get("/plan-requests/inbox")
def request_inbox(user=Depends(current_user)):
    profile = _require_profile(user)
    rows = store().select("plan_requests", {"status": "open"}, order="created_at", desc=True, limit=300)
    mine = {str(q.get("request_id")): q for q in store().select("plan_quotes", {"designer_id": user.id}, limit=500)}
    out = []
    for r in rows:
        if str(r.get("buyer_id")) == user.id:
            continue
        if not R.designer_matches_request({**profile, "user_id": user.id}, r):
            continue
        quote = mine.get(str(r.get("id")))
        out.append(_public_request(r, mine={"id": quote.get("id"), "price": quote.get("price"), "days": quote.get("days"), "status": quote.get("status")} if quote else None))
    return {"items": out}


@router.get("/plan-requests/{request_id}")
def get_request(request_id: str, user=Depends(current_user)):
    row = store().get("plan_requests", request_id)
    if not row:
        raise HTTPException(status_code=404, detail="Request not found")
    if str(row.get("buyer_id")) == user.id:
        return _public_request(row, quotes=_quotes_for(request_id, reveal=True))
    profile = _designer(user.id)
    if profile and R.designer_matches_request({**profile, "user_id": user.id}, row):
        quote = store().select("plan_quotes", {"request_id": request_id, "designer_id": user.id}, limit=1)
        return _public_request(row, mine=quote[0] if quote else None)
    if store().is_admin(user.id):
        return _public_request(row, quotes=_quotes_for(request_id, reveal=False))
    raise HTTPException(status_code=404, detail="Request not found")


@router.post("/plan-requests/{request_id}/quotes")
def send_quote(request_id: str, payload: dict = Body(...), user=Depends(current_user)):
    profile = _require_profile(user)
    row = store().get("plan_requests", request_id)
    if not row or row.get("status") != "open":
        raise HTTPException(status_code=404, detail="Request not found")
    if str(row.get("buyer_id")) == user.id:
        raise HTTPException(status_code=400, detail="You cannot quote on your own request")
    if not R.designer_matches_request({**profile, "user_id": user.id}, row):
        raise HTTPException(status_code=403, detail="This request is not for you")
    limiter.check(f"plan-quote:{user.id}", C.QUOTES_PER_HOUR, 3600)
    try:
        clean = R.clean_quote(payload)
    except R.Invalid as exc:
        _bad(exc)
    existing = store().select("plan_quotes", {"request_id": request_id, "designer_id": user.id}, limit=1)
    if existing:
        saved = store().update("plan_quotes", str(existing[0].get("id")), {**clean, "status": "sent"})
    else:
        saved = store().insert("plan_quotes", {**clean, "request_id": request_id, "designer_id": user.id, "status": "sent"})
        _record_response(user.id, str(row.get("created_at") or ""))
    return {"id": (saved or {}).get("id"), **clean, "status": "sent"}


def _record_response(designer_id: str, asked_at: str) -> None:
    from datetime import datetime, timezone

    try:
        asked = datetime.fromisoformat(asked_at.replace("Z", "+00:00"))
    except ValueError:
        return
    minutes = max(0.0, (datetime.now(timezone.utc) - asked).total_seconds() / 60)
    profile = _designer(designer_id) or {}
    previous = profile.get("response_minutes")
    samples = int(profile.get("response_samples") or 0)
    value = minutes if previous is None else (float(previous) * samples + minutes) / (samples + 1)
    store().update("designer_profiles", designer_id, {"response_minutes": round(value, 1), "response_samples": samples + 1})


@router.post("/plan-requests/{request_id}/quotes/{quote_id}/accept")
def accept_quote(request_id: str, quote_id: str, user=Depends(current_user)):
    row = store().get("plan_requests", request_id)
    if not row or str(row.get("buyer_id")) != user.id:
        raise HTTPException(status_code=404, detail="Request not found")
    if row.get("status") != "open":
        raise HTTPException(status_code=400, detail="This request is closed")
    quotes = store().select("plan_quotes", {"request_id": request_id}, limit=100)
    if not any(str(q.get("id")) == quote_id for q in quotes):
        raise HTTPException(status_code=404, detail="Quote not found")
    for q in quotes:
        if q.get("status") == "withdrawn":
            continue
        store().update("plan_quotes", str(q.get("id")), {"status": "accepted" if str(q.get("id")) == quote_id else "declined"})
    store().update("plan_requests", request_id, {"status": "awarded", "accepted_quote_id": quote_id})
    return _public_request({**row, "status": "awarded"}, quotes=_quotes_for(request_id, reveal=True))


@router.post("/plan-requests/{request_id}/close")
def close_request(request_id: str, user=Depends(current_user)):
    row = store().get("plan_requests", request_id)
    if not row or str(row.get("buyer_id")) != user.id:
        raise HTTPException(status_code=404, detail="Request not found")
    store().update("plan_requests", request_id, {"status": "closed"})
    return {"ok": True, "status": "closed"}


# ---------------------------------------------------------------- reports and takedown


@router.post("/plan-reports")
def report(payload: dict = Body(...), user=Depends(current_user)):
    limiter.check(f"plan-report:{user.id}", C.REPORTS_PER_HOUR, 3600)
    target_type = R.choice(payload.get("target_type"), {"plan", "designer"})
    reason = R.choice(payload.get("reason"), C.REPORT_REASONS)
    target_id = R.text(payload.get("target_id"), 64)
    if not target_type or not reason or not target_id:
        raise HTTPException(status_code=400, detail="Choose what is wrong")
    exists = store().get("plans", target_id) if target_type == "plan" else _designer(target_id)
    if not exists:
        raise HTTPException(status_code=404, detail="Not found")
    saved = store().insert(
        "plan_reports",
        {
            "reporter_id": user.id,
            "target_type": target_type,
            "target_id": target_id,
            "reason": reason,
            "note": R.text(payload.get("note"), 600),
            "status": "open",
            "source": "user",
        },
    )
    return {"ok": True, "id": saved.get("id")}


@router.post("/plan-takedown")
def takedown(request: Request, payload: dict = Body(...)):
    user = _optional_user(request)
    limiter.check(f"plan-takedown:{_client_key(request, user)}", 5, 24 * 3600, "Too many notices today")
    name = R.text(payload.get("claimant_name"), 120)
    contact = R.text(payload.get("contact"), 120)
    work = R.text(payload.get("original_work"), 1000)
    target = R.text(payload.get("plan_ref"), 200)
    if len(name) < 3 or len(contact) < 5 or len(work) < 10 or len(target) < 3:
        raise HTTPException(status_code=400, detail="Fill every field")
    if payload.get("good_faith") is not True or payload.get("accurate") is not True:
        raise HTTPException(status_code=400, detail="Confirm both statements")
    plan_id = target.rstrip("/").split("/")[-1][:64]
    saved = store().insert(
        "plan_reports",
        {
            "reporter_id": user.id if user else None,
            "target_type": "plan",
            "target_id": plan_id,
            "reason": "copyright",
            "note": work,
            "claimant_name": name,
            "claimant_contact": contact,
            "status": "open",
            "source": "takedown",
        },
    )
    return {"ok": True, "id": saved.get("id")}


# ---------------------------------------------------------------- admin


@router.get("/admin/plans/registrations")
def admin_registrations(status: str = "pending", user=Depends(_admin)):
    status = status if status in {"pending", "verified", "rejected"} else "pending"
    rows = store().select("designer_registrations", {"status": status}, order="submitted_at", desc=False, limit=100)
    profiles = {str(p.get("id")): p for p in store().select("designer_profiles", within=("id", [str(r.get("user_id")) for r in rows]), limit=200)}
    return {
        "items": [
            {
                "id": r.get("id"),
                "user_id": r.get("user_id"),
                "designer_name": (profiles.get(str(r.get("user_id"))) or {}).get("display_name") or "",
                "seller_type": (profiles.get(str(r.get("user_id"))) or {}).get("seller_type") or "",
                "body": r.get("body"),
                "body_other": r.get("body_other") or "",
                "number": r.get("number"),
                "holder_name": r.get("holder_name") or "",
                "expires_on": r.get("expires_on"),
                "status": R.registration_state(r),
                "submitted_at": r.get("submitted_at"),
            }
            for r in rows
        ]
    }


@router.get("/admin/plans/registrations/{reg_id}")
def admin_registration(reg_id: str, user=Depends(_admin)):
    row = store().get("designer_registrations", reg_id)
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    url = files().sign(C.PRIVATE_BUCKET, str(row.get("doc_key") or ""), C.SIGNED_URL_SECONDS) if row.get("doc_key") else None
    _audit(user.id, "registration_doc_viewed", "registration", reg_id)
    trail = store().select("plan_audit", {"target_id": reg_id}, order="created_at", desc=True, limit=30)
    item = {k: v for k, v in row.items() if k != "doc_key"}
    return {"registration": item, "document_url": url, "expires_in": C.SIGNED_URL_SECONDS, "audit": trail}


@router.post("/admin/plans/registrations/{reg_id}/decision")
def admin_decide_registration(reg_id: str, payload: dict = Body(...), user=Depends(_admin)):
    row = store().get("designer_registrations", reg_id)
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    if row.get("status") != "pending":
        raise HTTPException(status_code=400, detail="Already decided")
    action = R.choice(payload.get("action"), {"approve", "reject"})
    note = R.text(payload.get("note"), 500)
    if not action or len(note) < 3:
        raise HTTPException(status_code=400, detail="Choose approve or reject and write a note")
    status = "verified" if action == "approve" else "rejected"
    store().update(
        "designer_registrations",
        reg_id,
        {"status": status, "reviewer": user.id, "reviewer_note": note, "decided_at": now_iso()},
    )
    _audit(user.id, f"registration_{status}", "registration", reg_id, note)
    return {"ok": True, "status": status}


@router.get("/admin/plans/reports")
def admin_reports(status: str = "open", user=Depends(_admin)):
    status = status if status in {"open", "resolved"} else "open"
    rows = store().select("plan_reports", {"status": status}, order="created_at", desc=True, limit=100)
    plan_ids = [str(r.get("target_id")) for r in rows if r.get("target_type") == "plan"]
    titles = {str(p.get("id")): p.get("title") for p in store().select("plans", within=("id", plan_ids), limit=200)}
    items = []
    for r in rows:
        item = {k: r.get(k) for k in ("id", "target_type", "target_id", "reason", "note", "status", "source", "created_at", "claimant_name", "claimant_contact", "resolution")}
        item["target_title"] = titles.get(str(r.get("target_id")), "")
        items.append(item)
    return {"items": items}


@router.post("/admin/plans/reports/{report_id}/resolve")
def admin_resolve_report(report_id: str, payload: dict = Body(...), user=Depends(_admin)):
    row = store().get("plan_reports", report_id)
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    action = R.choice(payload.get("action"), {"dismiss", "pause_plan", "remove_plan"})
    note = R.text(payload.get("note"), 500)
    if not action or len(note) < 3:
        raise HTTPException(status_code=400, detail="Choose an action and write a note")
    if action != "dismiss" and row.get("target_type") == "plan" and store().get("plans", str(row.get("target_id"))):
        status = "paused" if action == "pause_plan" else "removed"
        store().update("plans", str(row.get("target_id")), {"status": status, "removed_by": "admin", "updated_at": now_iso()})
    store().update("plan_reports", report_id, {"status": "resolved", "resolution": action, "resolved_by": user.id, "resolved_at": now_iso()})
    _audit(user.id, f"report_{action}", "report", report_id, note)
    return {"ok": True}


@router.post("/admin/plans/{plan_id}/status")
def admin_plan_status(plan_id: str, payload: dict = Body(...), user=Depends(_admin)):
    row = store().get("plans", plan_id)
    if not row:
        raise HTTPException(status_code=404, detail="Plan not found")
    status = R.choice(payload.get("status"), {"published", "paused", "removed"})
    note = R.text(payload.get("note"), 500)
    if not status or len(note) < 3:
        raise HTTPException(status_code=400, detail="Choose a status and write a note")
    store().update("plans", plan_id, {"status": status, "removed_by": None if status == "published" else "admin", "updated_at": now_iso()})
    _audit(user.id, f"admin_{status}", "plan", plan_id, note)
    return {"ok": True, "status": status}
