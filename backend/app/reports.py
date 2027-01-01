"""Admin desk for user reports on listings and accounts.

A listing hidden here gets the status 'rejected': the owner can pause and resume their own
listing ('hidden'), but only an admin can bring back a rejected one.
"""

from __future__ import annotations

from collections import Counter

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app import admin_inbox
from app.security import account_status, db, profile_of, profile_role, profiles_by_ids
from app.trust import _admin, _audit, _iso

router = APIRouter()

HELD = "rejected"
ACTIONS = {"listing": {"dismiss", "hide", "restore"}, "profile": {"dismiss", "suspend"}}


class ResolveIn(BaseModel):
    target_type: str
    target_id: str
    action: str
    note: str
    model_config = {"extra": "ignore"}


def refuse_if_held(row: dict) -> None:
    if row.get("status") == HELD:
        raise HTTPException(status_code=403, detail="Jengo hid this listing after a review. Contact support.")


def reporters(rows: list[dict]) -> int:
    """People, not reports: one person reporting three times counts once."""
    return len({str(row.get("reporter_id")) for row in rows if row.get("reporter_id")})


def _find_profile(ident: str) -> dict | None:
    """People type a username in the report form; accept an id as well."""
    name = ident.strip().lstrip("@")
    res = db().table("profiles").select("*").eq("username", name).limit(1).execute()
    if res.data:
        return res.data[0]
    try:
        return profile_of(name)
    except Exception:  # not a uuid
        return None


def _person(profile: dict | None) -> dict | None:
    if not profile:
        return None
    return {
        "id": profile.get("id"),
        "username": profile.get("username"),
        "full_name": profile.get("full_name"),
        "status": account_status(profile),
        "is_admin": profile_role(profile) == "admin",
    }


def _target(kind: str, ident: str) -> dict | None:
    if kind == "profile":
        person = _person(_find_profile(ident))
        return person and {"title": person["full_name"] or person["username"], "status": person["status"], "owner": person}
    try:
        res = db().table("listings").select("id,title,status,owner_id").eq("id", ident).limit(1).execute()
    except Exception:  # not a uuid
        return None
    if not res.data:
        return None
    row = res.data[0]
    owner = profile_of(str(row["owner_id"])) if row.get("owner_id") else None
    return {"title": row.get("title"), "status": row.get("status") or "active", "owner": _person(owner)}


@router.get("/admin/reports")
def report_queue(status: str = "open", user=Depends(_admin)):
    status = status if status in {"open", "resolved"} else "open"
    try:
        rows = db().table("reports").select("*").eq("status", status).order("created_at", desc=True).limit(300).execute().data or []
    except Exception:
        raise HTTPException(status_code=503, detail="Reports are not ready")
    groups: dict[tuple[str, str], list[dict]] = {}
    for row in rows:
        groups.setdefault((row["target_type"], row["target_id"]), []).append(row)
    people = profiles_by_ids(list({str(row["reporter_id"]) for row in rows if row.get("reporter_id")}))
    items = []
    for (kind, ident), found in groups.items():
        items.append(
            {
                "target_type": kind,
                "target_id": ident,
                "target": _target(kind, ident),
                "people": reporters(found),
                "reasons": dict(Counter(row["reason_code"] for row in found).most_common()),
                "latest_at": found[0].get("created_at"),
                "resolution": found[0].get("resolution"),
                "resolution_note": found[0].get("resolution_note"),
                "reports": [
                    {
                        "id": row["id"],
                        "reason_code": row["reason_code"],
                        "note": row.get("note"),
                        "created_at": row.get("created_at"),
                        "reporter": (people.get(str(row.get("reporter_id"))) or {}).get("username"),
                    }
                    for row in found
                ],
            }
        )
    items.sort(key=lambda item: item["people"], reverse=True)  # stable: newest first within a count
    return {"items": items}


@router.post("/admin/reports/resolve")
def resolve_report(body: ResolveIn, user=Depends(_admin)):
    kind, ident, action, note = body.target_type, body.target_id.strip(), body.action, body.note.strip()
    if action not in ACTIONS.get(kind, set()):
        raise HTTPException(status_code=400, detail="Unsupported action")
    if len(note) < 3:
        raise HTTPException(status_code=400, detail="A note is required")
    found = db().table("reports").select("id").eq("status", "open").eq("target_type", kind).eq("target_id", ident).execute().data or []
    if not found:
        raise HTTPException(status_code=409, detail="These reports are already handled")
    target = _target(kind, ident)
    owner = (target or {}).get("owner") or {}
    if action != "dismiss":
        if not target:
            raise HTTPException(status_code=404, detail="It no longer exists. Dismiss the report.")
        if action == "suspend":
            if owner.get("is_admin"):
                raise HTTPException(status_code=400, detail="Admins cannot be suspended here")
            from app.main import _set_account_status

            _set_account_status(str(owner["id"]), "suspended")
        else:
            db().table("listings").update({"status": HELD if action == "hide" else "active"}).eq("id", ident).execute()
    db().table("reports").update(
        {"status": "resolved", "resolution": action, "resolution_note": note[:500], "resolved_by": user.id, "resolved_at": _iso()}
    ).in_("id", [row["id"] for row in found]).execute()
    _audit(owner.get("id"), f"report_{action}", None, actor=user.id, note=f"{kind} {ident}: {note}")
    admin_inbox.ping()
    return {"ok": True, "closed": len(found)}
