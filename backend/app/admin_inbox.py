"""Work waiting for an admin, and the live signal that it changed.

The MQTT broker is public, so the signal carries no counts, names or ids, and its topic does
not show who the admins are. The browser answers it by asking GET /admin/inbox, which checks
the admin role.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import os

from fastapi import APIRouter, Depends

from app import mqtt_bus
from app.security import current_user, db, require_admin

log = logging.getLogger("uvicorn.error")
router = APIRouter()


def topic() -> str:
    key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "jengo").encode()
    return f"jengo/{mqtt_bus.NS}/desk/{hmac.new(key, b'admin-desk', hashlib.sha256).hexdigest()[:32]}"


def ping() -> None:
    """Call after the change is saved. Never fails the request that caused it."""
    try:
        mqtt_bus.publish(topic(), {"type": "admin"})
    except Exception:
        log.warning("admin ping failed")


def _rows(table: str, column: str, value: str, fields: str = "id") -> list[dict]:
    return db().table(table).select(fields).eq(column, value).limit(1000).execute().data or []


def _verification() -> int:
    return len(_rows("verification_requests", "status", "pending"))


def _reports() -> int:
    # Listings and accounts, as on the reports page, not single reports.
    return len({(r["target_type"], r["target_id"]) for r in _rows("reports", "status", "open", "target_type,target_id")})


def _plans() -> int:
    from app.plans import config

    if not config.plans_enabled():
        return 0
    queues = (
        ("designer_registrations", "status", "pending"),
        ("plan_reports", "status", "open"),
        ("plan_orders", "status", "disputed"),
        ("plan_files", "scan_status", "pending"),
        ("plan_request_files", "scan_status", "pending"),
    )
    return sum(len(_rows(*queue)) for queue in queues)


def counts() -> dict[str, int | None]:
    """None means the count could not be read, which is not the same as nothing waiting."""
    out: dict[str, int | None] = {}
    for name, read in (("verification", _verification), ("reports", _reports), ("plans", _plans)):
        try:
            out[name] = read()
        except Exception as exc:
            log.warning("admin inbox %s failed: %s", name, type(exc).__name__)
            out[name] = None
    return out


@router.get("/admin/inbox")
def inbox(user=Depends(current_user)):
    require_admin(user)
    return {"counts": counts(), "topic": topic()}
