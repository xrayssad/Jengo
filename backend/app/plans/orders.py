"""Ramani orders. Payment happens outside Jengo; the seller confirms it.

requested -> (seller) accept -> awaiting_payment -> (buyer) "Nimelipa" (a note, not proof)
          -> (seller) release -> granted -> (buyer) confirm -> completed
Free packages go straight to granted. Either side may cancel before granted; requested
orders expire after 14 days; either side may dispute; an admin resolves. A seller who
refunded outside the app marks it, which revokes access and voids the licence.

Nothing here can mark an order paid on the buyer's word: only the seller (or an admin)
releases files. Every route answers 404 while PLANS_ENABLED is off.
"""

from __future__ import annotations

import logging
import os
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends, HTTPException, Request

from app.plans import config as C
from app.plans import licence as L
from app.plans import payments as P
from app.plans import rules as R
from app.plans.api import _admin, _audit, _sellers, _thread_key, require_enabled
from app.plans.limits import gate
from app.plans.store import files, store
from app.security import current_user

log = logging.getLogger("jengo.plans")

router = APIRouter(dependencies=[Depends(require_enabled)], tags=["plan-orders"])

ORDER_MARK = "[[order]]"


# ---------------------------------------------------------------- helpers


def _now() -> datetime:
    clock = getattr(store(), "clock", None)
    return clock() if clock else datetime.now(timezone.utc)


def _iso(when: datetime | None = None) -> str:
    return (when or _now()).isoformat()


def _parse(raw) -> datetime | None:
    try:
        return datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None


def app_url() -> str:
    return (os.environ.get("PUBLIC_APP_URL") or "https://jengo-pi.vercel.app").rstrip("/")


def _code(prefix: str) -> str:
    return R.short_code(prefix, secrets.token_bytes(8))


def _name(user_id: str) -> str:
    person = store().profiles([user_id]).get(user_id) or {}
    return person.get("full_name") or person.get("username") or ""


def _notify(users: list[str], payload: dict) -> None:
    try:
        from app import mqtt_bus

        mqtt_bus.notify_users([u for u in users if u], payload)
    except Exception:
        log.warning("plan order notify failed")


def _system_message(order: dict, actor: str, event: str) -> None:
    """A line in the buyer-seller plan chat, so the conversation shows each step."""
    key = _thread_key(str(order["plan_id"]), str(order["buyer_id"]), str(order["seller_id"]))
    body = f"{ORDER_MARK} {order.get('code')} {event}"
    try:
        store().insert("jengo_messages", {"thread_key": key, "kind": "plan_dm", "sender_id": actor, "body": body, "booking_id": None, "listing_id": None})
    except Exception:
        log.warning("plan order chat message failed event=%s", event)
    others = [u for u in (str(order["buyer_id"]), str(order["seller_id"])) if u != actor]
    _notify(others, {"type": "plan_order", "order_id": str(order["id"]), "event": event, "thread_key": key})


def _event(order: dict, actor: str | None, kind: str, before: str | None, after: str | None, note: str = "") -> None:
    try:
        store().insert("plan_order_events", {"order_id": str(order["id"]), "actor_id": actor, "kind": kind, "from_status": before, "to_status": after, "note": note[:300]})
    except Exception:
        log.warning("plan order event write failed kind=%s", kind)
    _audit(actor, f"order_{kind}", "plan_order", str(order["id"]), f"{before}->{after}")


def _expire_if_due(order: dict) -> dict:
    if order.get("status") != "requested":
        return order
    due = _parse(order.get("expires_at"))
    if not due or _now() < due:
        return order
    moved = store().transition("plan_orders", str(order["id"]), {"requested"}, {"status": "expired", "updated_at": _iso()})
    if moved:
        _event(moved, None, "expired", "requested", "expired")
        return moved
    return store().get("plan_orders", str(order["id"])) or order


def _role(order: dict, user) -> str:
    uid = str(user.id)
    if str(order.get("buyer_id")) == uid:
        return "buyer"
    if str(order.get("seller_id")) == uid:
        return "seller"
    if store().is_admin(uid):
        return "admin"
    return ""


def _order_for(order_id: str, user, roles: set[str]) -> tuple[dict, str]:
    order = store().get("plan_orders", order_id)
    role = _role(order, user) if order else ""
    if not order or role not in roles:
        raise HTTPException(status_code=404, detail="Order not found")
    return _expire_if_due(order), role


def has_access(order: dict) -> bool:
    if order.get("licence_void"):
        return False
    if order.get("status") in C.ORDER_ACCESS:
        return True
    return order.get("status") == "disputed" and order.get("dispute_from") in C.ORDER_ACCESS


def _deliverables(order: dict) -> list[dict]:
    """Clean files of the plan that belong to the ordered package's formats."""
    rows = store().select("plan_files", {"plan_id": str(order["plan_id"])}, order="created_at", desc=False, limit=50)
    clean = [r for r in rows if (r.get("scan_status") or "pending") == "clean"]
    formats = (order.get("snapshot") or {}).get("formats") or []
    allowed = set(C.ALWAYS_DELIVER)
    for fmt in formats:
        allowed |= C.FORMAT_EXTS.get(fmt, set())
    picked = [r for r in clean if os.path.splitext(str(r.get("name") or r.get("path") or ""))[1].lower() in allowed]
    return picked or clean


def public_order(order: dict, role: str, *, people: dict | None = None) -> dict:
    status = order.get("status")
    people = people or {}
    buyer = people.get(str(order.get("buyer_id"))) or {}
    item = {
        "id": order.get("id"),
        "code": order.get("code"),
        "status": status,
        "plan_id": order.get("plan_id"),
        "snapshot": order.get("snapshot") or {},
        "license": order.get("license"),
        "price": order.get("price") or 0,
        "currency": order.get("currency") or "TZS",
        "buyer_id": order.get("buyer_id"),
        "seller_id": order.get("seller_id"),
        "buyer_name": buyer.get("full_name") or buyer.get("username") or (order.get("snapshot") or {}).get("buyer_name") or "",
        "buyer_note": order.get("buyer_note") or "",
        "seller_note": order.get("seller_note") or "",
        "buyer_paid_at": order.get("buyer_paid_at"),
        "buyer_paid_note": order.get("buyer_paid_note") or "",
        "granted_at": order.get("granted_at"),
        "completed_at": order.get("completed_at"),
        "close_note": order.get("close_note") or "",
        "dispute_reason": order.get("dispute_reason"),
        "dispute_note": order.get("dispute_note") or "",
        "dispute_by": order.get("dispute_by"),
        "disputed_at": order.get("disputed_at"),
        "resolution": order.get("resolution"),
        "resolution_note": order.get("resolution_note") or "",
        "refunded_at": order.get("refunded_at"),
        "licence_no": order.get("licence_no"),
        "licence_valid": bool(order.get("licence_no")) and has_access(order),
        "access": has_access(order),
        "expires_at": order.get("expires_at"),
        "created_at": order.get("created_at"),
        "updated_at": order.get("updated_at"),
        "role": role,
        "actions": actions_for(order, role),
    }
    review = store().select("plan_reviews", {"order_id": str(order.get("id"))}, limit=1)
    item["reviewed"] = bool(review)
    return item


def actions_for(order: dict, role: str) -> list[str]:
    s = order.get("status")
    out: list[str] = []
    if role == "seller":
        if s == "requested":
            out += ["accept", "decline"]
        if s == "awaiting_payment":
            out += ["release"]
        if s in C.ORDER_OPEN:
            out += ["cancel"]
        if s in C.ORDER_ACCESS or (s == "disputed" and order.get("dispute_from") in C.ORDER_ACCESS):
            out += ["refund"]
        if s in {"awaiting_payment", "granted", "completed"}:
            out += ["dispute"]
    elif role == "buyer":
        if s == "awaiting_payment":
            out += ["mark_paid"]
        if s in C.ORDER_OPEN:
            out += ["cancel"]
        if s == "granted":
            out += ["confirm"]
        if s in {"awaiting_payment", "granted", "completed"}:
            out += ["dispute"]
        if s == "completed" and not store().select("plan_reviews", {"order_id": str(order.get("id"))}, limit=1):
            out += ["review"]
    elif role == "admin":
        if s == "disputed":
            out += ["resolve"]
        if has_access(order):
            out += ["revoke"]
    return out


def _move(order: dict, actor: str, kind: str, allowed: set[str], patch: dict, event_text: str, note: str = "") -> dict:
    before = str(order.get("status"))
    moved = store().transition("plan_orders", str(order["id"]), allowed, {**patch, "updated_at": _iso()})
    if not moved:
        raise HTTPException(status_code=409, detail="This order changed. Reload and try again")
    _event(moved, actor, kind, before, str(moved.get("status")), note)
    _system_message(moved, actor, event_text)
    return moved


def _grant_patch(order: dict) -> dict:
    return {"status": "granted", "granted_at": _iso(), "licence_no": order.get("licence_no") or _code("JL"), "licence_void": False}


def _note(payload: dict, key: str = "note") -> str:
    return R.text(payload.get(key), C.MAX_ORDER_NOTE)


# ---------------------------------------------------------------- create


@router.get("/plan-payments/status")
def payments_status():
    return P.status()


@router.post("/plans/{plan_id}/orders")
def create_order(plan_id: str, request: Request, payload: dict = Body(...), user=Depends(current_user)):
    gate("order", request, user)
    plan = store().get("plans", plan_id)
    if not plan or plan.get("status") != "published":
        raise HTTPException(status_code=404, detail="Plan not found")
    seller_id = str(plan.get("seller_id"))
    buyer_id = str(user.id)
    if seller_id == buyer_id:
        raise HTTPException(status_code=400, detail="You cannot order your own plan")
    if payload.get("accept_terms") is not True:
        raise HTTPException(status_code=400, detail="Accept the licence terms first")
    package_id = R.text(payload.get("package_id"), 64)
    found = store().select("plan_packages", {"id": package_id, "plan_id": plan_id}, limit=1) if package_id else []
    if not found:
        raise HTTPException(status_code=404, detail="Package not found. Reload the page")
    package = found[0]
    mine = store().select("plan_orders", {"buyer_id": buyer_id, "plan_id": plan_id}, limit=50)
    active = [o for o in (_expire_if_due(o) for o in mine) if o.get("status") in C.ORDER_OPEN | {"disputed"}]
    if active:
        raise HTTPException(status_code=409, detail="You already have an open order for this plan")
    seller = _sellers([seller_id]).get(seller_id) or {}
    price = int(package.get("price") or 0)
    free = price == 0
    now = _now()
    order = store().insert(
        "plan_orders",
        {
            "id": str(uuid.uuid4()),
            "code": _code("JO"),
            "plan_id": plan_id,
            "package_id": package_id,
            "buyer_id": buyer_id,
            "seller_id": seller_id,
            "snapshot": {
                "plan_title": plan.get("title") or "",
                "plan_code": plan.get("code") or "",
                "readiness": plan.get("readiness") or "concept",
                "cover_url": plan.get("cover_url") or "",
                "package_name": package.get("name") or "",
                "formats": package.get("formats") or [],
                "modifications": bool(package.get("modifications")),
                "revisions": package.get("revisions") or 0,
                "delivery_days": package.get("delivery_days") or 0,
                "list_price": price,
                "seller_name": seller.get("firm_name") or seller.get("name") or "",
                "terms_version": C.LICENCE_TERMS_VERSION,
            },
            "license": package.get("license"),
            "price": price,
            "currency": "TZS",
            "status": "requested",
            "buyer_note": _note(payload),
            "expires_at": _iso(now + timedelta(days=C.ORDER_REQUEST_DAYS)),
            "updated_at": _iso(now),
        },
    )
    _event(order, buyer_id, "requested", None, "requested")
    _system_message(order, buyer_id, "requested")
    if free:
        order = _move(order, seller_id, "granted_free", {"requested"}, _grant_patch(order), "granted")
    return public_order(order, "buyer")


# ---------------------------------------------------------------- transitions


def order_action(order_id: str, action: str, request: Request, payload: dict = Body(default={}), user=Depends(current_user)):
    order, role = _order_for(order_id, user, {"buyer", "seller", "admin"})
    if action not in actions_for(order, role):
        raise HTTPException(status_code=409, detail="You cannot do that on this order now")
    gate("dispute" if action == "dispute" else "order_action", request, user)
    uid = str(user.id)
    note = _note(payload)
    if action == "accept":
        patch: dict = {"status": "awaiting_payment", "seller_note": note}
        if payload.get("price") is not None:
            price = R.money(payload.get("price"))
            if price is None:
                raise HTTPException(status_code=400, detail="Write a valid price")
            patch["price"] = price
        if payload.get("license") is not None:
            lic = R.choice(payload.get("license"), C.LICENSES)
            if not lic:
                raise HTTPException(status_code=400, detail="Choose a licence")
            patch["license"] = lic
        if patch.get("price", order.get("price")) == 0:
            patch.update(_grant_patch(order))
            moved = _move(order, uid, "accepted_free", {"requested"}, patch, "granted", note)
        else:
            moved = _move(order, uid, "accepted", {"requested"}, patch, "accepted", note)
    elif action == "decline":
        moved = _move(order, uid, "declined", {"requested"}, {"status": "declined", "closed_by": uid, "close_note": note}, "declined", note)
    elif action == "cancel":
        moved = _move(order, uid, "cancelled", C.ORDER_OPEN, {"status": "cancelled", "closed_by": uid, "close_note": note}, "cancelled", note)
    elif action == "mark_paid":
        before = order.get("status")
        moved = store().transition("plan_orders", order_id, {"awaiting_payment"}, {"buyer_paid_at": _iso(), "buyer_paid_note": note, "updated_at": _iso()})
        if not moved:
            raise HTTPException(status_code=409, detail="This order changed. Reload and try again")
        _event(moved, uid, "buyer_marked_paid", before, before, note)
        _system_message(moved, uid, "buyer_paid")
    elif action == "release":
        moved = _move(order, uid, "released", {"awaiting_payment"}, _grant_patch(order), "granted", note)
    elif action == "confirm":
        moved = _move(order, uid, "completed", {"granted"}, {"status": "completed", "completed_at": _iso()}, "completed", note)
    elif action == "dispute":
        reason = R.choice(payload.get("reason"), {"not_paid", "files_wrong", "files_missing", "no_response", "other"})
        if not reason:
            raise HTTPException(status_code=400, detail="Choose a reason")
        if len(note) < 10:
            raise HTTPException(status_code=400, detail="Describe the problem in a few words")
        moved = _move(
            order, uid, "disputed", {"awaiting_payment", "granted", "completed"},
            {"status": "disputed", "dispute_from": order.get("status"), "dispute_by": uid, "dispute_reason": reason, "dispute_note": note, "disputed_at": _iso()},
            "disputed", reason,
        )
    elif action == "refund":
        moved = _move(order, uid, "refunded", {"granted", "completed", "disputed"}, {"status": "refunded", "refunded_at": _iso(), "licence_void": True, "close_note": note}, "refunded", note)
    elif action == "revoke":
        if len(note) < 3:
            raise HTTPException(status_code=400, detail="Write a short note for the record")
        moved = _move(order, uid, "revoked", {"granted", "completed", "disputed"}, {"status": "revoked", "licence_void": True, "resolution": "revoked", "resolution_note": note, "resolved_by": uid, "resolved_at": _iso()}, "revoked", note)
    elif action == "resolve":
        outcome = R.choice(payload.get("outcome"), {"restore", "revoke", "refunded", "cancel"})
        if not outcome:
            raise HTTPException(status_code=400, detail="Choose an outcome")
        if len(note) < 3:
            raise HTTPException(status_code=400, detail="Write a short note for the record")
        base = {"resolution": outcome, "resolution_note": note, "resolved_by": uid, "resolved_at": _iso()}
        if outcome == "restore":
            back = order.get("dispute_from") or "awaiting_payment"
            patch = {**base, "status": back}
        elif outcome == "revoke":
            patch = {**base, "status": "revoked", "licence_void": True}
        elif outcome == "refunded":
            patch = {**base, "status": "refunded", "licence_void": True, "refunded_at": _iso()}
        else:
            if order.get("dispute_from") in C.ORDER_ACCESS:
                raise HTTPException(status_code=400, detail="Files were already released. Revoke or record a refund instead")
            patch = {**base, "status": "cancelled"}
        moved = _move(order, uid, f"resolved_{outcome}", {"disputed"}, patch, f"resolved_{outcome}", note)
    else:
        raise HTTPException(status_code=404, detail="Not found")
    people = store().profiles([str(moved.get("buyer_id"))])
    return public_order(moved, role, people=people)


# ---------------------------------------------------------------- reading


def _with_people(rows: list[dict], role_of) -> list[dict]:
    people = store().profiles(sorted({str(r.get("buyer_id")) for r in rows}))
    return [public_order(r, role_of(r), people=people) for r in rows]


@router.get("/plan-orders/mine")
def my_orders(user=Depends(current_user)):
    rows = [_expire_if_due(r) for r in store().select("plan_orders", {"buyer_id": str(user.id)}, order="created_at", desc=True, limit=200)]
    return {"items": _with_people(rows, lambda _: "buyer")}


@router.get("/plan-orders/sales")
def my_sales(user=Depends(current_user)):
    rows = [_expire_if_due(r) for r in store().select("plan_orders", {"seller_id": str(user.id)}, order="created_at", desc=True, limit=300)]
    done = [r for r in rows if r.get("status") in C.ORDER_ACCESS]
    return {
        "items": _with_people(rows, lambda _: "seller"),
        "totals": {
            "open": len([r for r in rows if r.get("status") in C.ORDER_OPEN]),
            "granted": len(done),
            "value": sum(int(r.get("price") or 0) for r in done),
            "disputed": len([r for r in rows if r.get("status") == "disputed"]),
        },
    }


@router.get("/plan-orders/{order_id}")
def get_order(order_id: str, user=Depends(current_user)):
    order, role = _order_for(order_id, user, {"buyer", "seller", "admin"})
    return public_order(order, role, people=store().profiles([str(order.get("buyer_id"))]))


@router.get("/plan-orders/{order_id}/events")
def order_events(order_id: str, user=Depends(current_user)):
    order, _ = _order_for(order_id, user, {"buyer", "seller", "admin"})
    who = {str(order.get("buyer_id")): "buyer", str(order.get("seller_id")): "seller"}
    rows = store().select("plan_order_events", {"order_id": order_id}, order="created_at", desc=False, limit=100)
    return {"items": [{"kind": r.get("kind"), "from": r.get("from_status"), "to": r.get("to_status"), "at": r.get("created_at"), "by": who.get(str(r.get("actor_id")), "jengo" if r.get("actor_id") else "system")} for r in rows]}


# ---------------------------------------------------------------- licence and delivery


def _licence_info(order: dict) -> dict:
    buyer = store().profiles([str(order["buyer_id"])]).get(str(order["buyer_id"])) or {}
    snap = order.get("snapshot") or {}
    return {
        "licence_no": order.get("licence_no"),
        "buyer": buyer.get("full_name") or buyer.get("username") or "",
        "seller": snap.get("seller_name") or "",
        "plan_title": snap.get("plan_title") or "",
        "plan_code": snap.get("plan_code") or "",
        "license": order.get("license"),
        "issued": _parse(order.get("granted_at")) or _now(),
        "order_code": order.get("code"),
        "verify_url": f"{app_url()}/plans/licence?no={order.get('licence_no')}",
        "terms_version": snap.get("terms_version") or C.LICENCE_TERMS_VERSION,
    }


def _require_access(order: dict) -> None:
    if not has_access(order):
        raise HTTPException(status_code=403, detail="The files open when the seller releases them")


@router.get("/plan-orders/{order_id}/files")
def order_files(order_id: str, user=Depends(current_user)):
    order, role = _order_for(order_id, user, {"buyer", "admin"})
    _require_access(order)
    return {
        "items": [{"id": r.get("id"), "name": r.get("name"), "size": r.get("size")} for r in _deliverables(order)],
        "per_day": C.DOWNLOADS_PER_FILE_PER_DAY,
    }


def _put_once(path: str, data: bytes) -> None:
    """Cache a generated file. A parallel request may have written it first; that copy is fine."""
    try:
        files().put(C.PRIVATE_BUCKET, path, data, "application/pdf")
    except Exception:
        if files().get(C.PRIVATE_BUCKET, path) is None:
            raise


def _sign_private(path: str) -> str:
    url = files().sign(C.PRIVATE_BUCKET, path, C.SIGNED_URL_SECONDS)
    if not url:
        raise HTTPException(status_code=404, detail="File not found")
    return url


@router.post("/plan-orders/{order_id}/files/{file_id}/link")
def order_file_link(order_id: str, file_id: str, request: Request, user=Depends(current_user)):
    order, _ = _order_for(order_id, user, {"buyer"})
    _require_access(order)
    row = next((r for r in _deliverables(order) if str(r.get("id")) == file_id), None)
    if not row:
        raise HTTPException(status_code=404, detail="File not found")
    gate("file_link", request, user)
    allowed, retry = store().throttle(f"plans:dl:{order_id}:{file_id}", C.DOWNLOADS_PER_FILE_PER_DAY, 24 * 3600)
    if not allowed:
        raise HTTPException(status_code=429, detail="Download limit reached for today", headers={"Retry-After": str(retry)})
    path = str(row.get("path"))
    if path.lower().endswith(".pdf"):
        stamped = f"orders/{order_id}/{file_id}.pdf"
        if files().get(C.PRIVATE_BUCKET, stamped) is None:
            data = files().get(C.PRIVATE_BUCKET, path)
            if data is None:
                raise HTTPException(status_code=404, detail="File not found")
            try:
                _put_once(stamped, L.stamp_pdf(data, _licence_info(order)))
                path = stamped
            except ValueError:
                log.warning("plan deliverable not stamped: unreadable pdf")
        else:
            path = stamped
    _audit(str(user.id), "order_download", "plan_file", file_id, f"order={order_id}")
    return {"url": _sign_private(path), "expires_in": C.SIGNED_URL_SECONDS}


@router.post("/plan-orders/{order_id}/licence")
def licence_link(order_id: str, user=Depends(current_user)):
    order, _ = _order_for(order_id, user, {"buyer", "seller", "admin"})
    if not order.get("licence_no"):
        raise HTTPException(status_code=404, detail="No licence yet")
    if not has_access(order):
        raise HTTPException(status_code=410, detail="This licence is no longer valid")
    path = order.get("licence_path")
    if not path or files().get(C.PRIVATE_BUCKET, path) is None:
        path = f"orders/{order_id}/licence-{order.get('licence_no')}.pdf"
        _put_once(path, L.certificate_pdf(_licence_info(order)))
        store().update("plan_orders", order_id, {"licence_path": path})
    _audit(str(user.id), "licence_download", "plan_order", order_id)
    return {"url": _sign_private(path), "expires_in": C.SIGNED_URL_SECONDS}


@router.get("/plan-licences/{licence_no}")
def check_licence(licence_no: str, request: Request):
    """Public check for builders and authorities. Shows initials only."""
    gate("licence_check", request)
    number = R.text(licence_no, 20).upper()
    rows = store().select("plan_orders", {"licence_no": number}, limit=1) if number else []
    if not rows:
        raise HTTPException(status_code=404, detail="No licence with this number")
    order = rows[0]
    snap = order.get("snapshot") or {}
    buyer = store().profiles([str(order["buyer_id"])]).get(str(order["buyer_id"])) or {}
    return {
        "licence_no": number,
        "valid": has_access(order),
        "license": order.get("license"),
        "plan_id": order.get("plan_id"),
        "plan_code": snap.get("plan_code") or "",
        "plan_title": snap.get("plan_title") or "",
        "seller_name": snap.get("seller_name") or "",
        "licensee": R.initials(buyer.get("full_name") or buyer.get("username") or ""),
        "issued_at": order.get("granted_at"),
    }


# ---------------------------------------------------------------- admin


@router.get("/admin/plans/orders")
def admin_orders(status: str = "disputed", user=Depends(_admin)):
    if status not in C.ORDER_STATUSES | {"all"}:
        raise HTTPException(status_code=400, detail="Unknown status")
    eq = {} if status == "all" else {"status": status}
    rows = store().select("plan_orders", eq, order="updated_at", desc=True, limit=300)
    return {"items": _with_people(rows, lambda _: "admin")}


# Registered last so the fixed paths above (licence, files, events) win.
router.add_api_route("/plan-orders/{order_id}/{action}", order_action, methods=["POST"])
