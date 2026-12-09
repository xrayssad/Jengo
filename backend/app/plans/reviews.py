"""Ramani: verified reviews, the custom-request lifecycle and saved designers.

A review exists only for a completed order or a completed custom request with an accepted
quote: one per order or request. The designer may reply once. Anyone signed in can report
a review; an admin hides or shows it.
"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Body, Depends, HTTPException, Request

from app.plans import config as C
from app.plans import rules as R
from app.plans.api import _admin, _audit, _bad, _public_request, _quotes_for, _sellers, notify, request_status, require_enabled
from app.plans.limits import gate
from app.plans.store import store
from app.security import current_user

router = APIRouter(dependencies=[Depends(require_enabled)], tags=["plan-reviews"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def public_review(row: dict, people: dict, *, admin: bool = False) -> dict:
    person = people.get(str(row.get("reviewer_id"))) or {}
    name = person.get("full_name") or person.get("username") or ""
    item = {
        "id": row.get("id"),
        "plan_id": row.get("plan_id"),
        "designer_id": row.get("designer_id"),
        "source": "order" if row.get("order_id") else "request",
        **{key: row.get(key) for key in C.REVIEW_CATEGORIES},
        "average": round(sum(int(row.get(k) or 0) for k in C.REVIEW_CATEGORIES) / len(C.REVIEW_CATEGORIES), 1),
        "body": row.get("body") or "",
        "reply": row.get("reply"),
        "replied_at": row.get("replied_at"),
        "reviewer": name.split(" ")[0] if name else "",
        "created_at": row.get("created_at"),
        "verified": True,
    }
    if admin:
        item.update({"status": row.get("status"), "reviewer_id": row.get("reviewer_id"), "order_id": row.get("order_id"), "request_id": row.get("request_id"), "hidden_note": row.get("hidden_note")})
    return item


def _list(eq: dict, column: str, value: str) -> dict:
    rows = store().select("plan_reviews", {**eq, column: value, "status": "visible"}, order="created_at", desc=True, limit=100)
    people = store().profiles(sorted({str(r.get("reviewer_id")) for r in rows}))
    return {"items": [public_review(r, people) for r in rows], "summary": R.rating_summary(rows)}


@router.get("/plans/{plan_id}/reviews")
def plan_reviews(plan_id: str):
    return _list({}, "plan_id", plan_id)


@router.get("/designers/{designer_id}/reviews")
def designer_reviews(designer_id: str):
    return _list({}, "designer_id", designer_id)


def _insert_review(clean: dict, *, reviewer: str, designer: str, plan_id: str | None, order_id: str | None = None, request_id: str | None = None) -> dict:
    row = {**clean, "reviewer_id": reviewer, "designer_id": designer, "plan_id": plan_id, "order_id": order_id, "request_id": request_id, "status": "visible"}
    try:
        saved = store().insert("plan_reviews", row)
    except Exception as exc:  # unique index: one review per order or request
        raise HTTPException(status_code=409, detail="You already reviewed this") from exc
    _audit(reviewer, "review", "plan_review", str(saved.get("id")))
    notify([designer], {"type": "plan_review", "review_id": str(saved.get("id"))})
    return public_review(saved, store().profiles([reviewer]))


@router.post("/plan-orders/{order_id}/review")
def review_order(order_id: str, request: Request, payload: dict = Body(...), user=Depends(current_user)):
    order = store().get("plan_orders", order_id)
    if not order or str(order.get("buyer_id")) != str(user.id):
        raise HTTPException(status_code=404, detail="Order not found")
    if order.get("status") != "completed":
        raise HTTPException(status_code=409, detail="You can review after you confirm you received the files")
    if store().select("plan_reviews", {"order_id": order_id}, limit=1):
        raise HTTPException(status_code=409, detail="You already reviewed this")
    gate("review", request, user)
    try:
        clean = R.clean_review(payload)
    except R.Invalid as exc:
        _bad(exc)
    return _insert_review(clean, reviewer=str(user.id), designer=str(order.get("seller_id")), plan_id=str(order.get("plan_id")), order_id=order_id)


@router.post("/plan-requests/{request_id}/review")
def review_request(request_id: str, request: Request, payload: dict = Body(...), user=Depends(current_user)):
    row = store().get("plan_requests", request_id)
    if not row or str(row.get("buyer_id")) != str(user.id):
        raise HTTPException(status_code=404, detail="Request not found")
    quote = store().get("plan_quotes", str(row.get("accepted_quote_id") or "")) if row.get("accepted_quote_id") else None
    if row.get("status") != "completed" or not quote:
        raise HTTPException(status_code=409, detail="You can review after the work is marked complete")
    if store().select("plan_reviews", {"request_id": request_id}, limit=1):
        raise HTTPException(status_code=409, detail="You already reviewed this")
    gate("review", request, user)
    try:
        clean = R.clean_review(payload)
    except R.Invalid as exc:
        _bad(exc)
    return _insert_review(clean, reviewer=str(user.id), designer=str(quote.get("designer_id")), plan_id=None, request_id=request_id)


@router.post("/plan-reviews/{review_id}/reply")
def reply_review(review_id: str, request: Request, payload: dict = Body(...), user=Depends(current_user)):
    row = store().get("plan_reviews", review_id)
    if not row or str(row.get("designer_id")) != str(user.id):
        raise HTTPException(status_code=404, detail="Review not found")
    text = R.text(payload.get("body"), 800)
    if len(text) < 2:
        raise HTTPException(status_code=400, detail="Write a reply")
    gate("review", request, user)
    moved = store().transition("plan_reviews", review_id, {"visible", "hidden"}, {"reply": text, "replied_at": _now()}) if not row.get("reply") else None
    if not moved:
        raise HTTPException(status_code=409, detail="You already replied")
    return public_review(moved, store().profiles([str(row.get("reviewer_id"))]))


@router.post("/plan-reviews/{review_id}/report")
def report_review(review_id: str, request: Request, payload: dict = Body(default={}), user=Depends(current_user)):
    if not store().get("plan_reviews", review_id):
        raise HTTPException(status_code=404, detail="Review not found")
    gate("report", request, user)
    reason = R.choice(payload.get("reason"), C.REPORT_REASONS) or "other"
    store().insert("plan_reports", {"reporter_id": str(user.id), "target_type": "review", "target_id": review_id, "reason": reason, "note": R.text(payload.get("note"), 600), "status": "open", "source": "user"})
    return {"ok": True}


@router.get("/admin/plans/reviews")
def admin_reviews(status: str = "reported", user=Depends(_admin)):
    if status == "reported":
        reports = store().select("plan_reports", {"target_type": "review", "status": "open"}, order="created_at", desc=True, limit=200)
        ids = sorted({str(r.get("target_id")) for r in reports})
        rows = store().select("plan_reviews", within=("id", ids), limit=200) if ids else []
        notes = {}
        for rep in reports:
            notes.setdefault(str(rep.get("target_id")), []).append({"id": rep.get("id"), "reason": rep.get("reason"), "note": rep.get("note")})
    else:
        rows = store().select("plan_reviews", {} if status == "all" else {"status": status}, order="created_at", desc=True, limit=200)
        notes = {}
    people = store().profiles(sorted({str(r.get("reviewer_id")) for r in rows}))
    return {"items": [{**public_review(r, people, admin=True), "reports": notes.get(str(r.get("id")), [])} for r in rows]}


@router.post("/admin/plans/reviews/{review_id}/visibility")
def admin_review_visibility(review_id: str, payload: dict = Body(...), user=Depends(_admin)):
    status = R.choice(payload.get("status"), {"visible", "hidden"})
    note = R.text(payload.get("note"), 300)
    if not status or len(note) < 3:
        raise HTTPException(status_code=400, detail="Choose visible or hidden and write a note")
    row = store().update("plan_reviews", review_id, {"status": status, "hidden_note": note})
    if not row:
        raise HTTPException(status_code=404, detail="Review not found")
    for rep in store().select("plan_reports", {"target_type": "review", "target_id": review_id, "status": "open"}, limit=50):
        store().update("plan_reports", str(rep.get("id")), {"status": "resolved", "resolution": f"review_{status}", "resolved_by": str(user.id), "resolved_at": _now()})
    _audit(str(user.id), f"review_{status}", "plan_review", review_id, note)
    return public_review(row, store().profiles([str(row.get("reviewer_id"))]), admin=True)


# ---------------------------------------------------------------- custom request lifecycle


def _own_request(request_id: str, user) -> dict:
    row = store().get("plan_requests", request_id)
    if not row or str(row.get("buyer_id")) != str(user.id):
        raise HTTPException(status_code=404, detail="Request not found")
    return row


@router.post("/plan-requests/{request_id}/quotes/{quote_id}/decline")
def decline_quote(request_id: str, quote_id: str, user=Depends(current_user)):
    row = _own_request(request_id, user)
    quote = store().get("plan_quotes", quote_id)
    if not quote or str(quote.get("request_id")) != request_id:
        raise HTTPException(status_code=404, detail="Quote not found")
    if request_status(row) != "open" or quote.get("status") != "sent":
        raise HTTPException(status_code=409, detail="This quote can no longer be declined")
    store().update("plan_quotes", quote_id, {"status": "declined"})
    notify([str(quote.get("designer_id"))], {"type": "plan_request", "request_id": request_id, "event": "declined"})
    return _public_request(row, quotes=_quotes_for(request_id, reveal=True))


@router.post("/plan-requests/{request_id}/complete")
def complete_request(request_id: str, user=Depends(current_user)):
    row = _own_request(request_id, user)
    if row.get("status") != "awarded":
        raise HTTPException(status_code=409, detail="Only an engaged request can be completed")
    now = _now()
    store().update("plan_requests", request_id, {"status": "completed", "completed_at": now})
    quote = store().get("plan_quotes", str(row.get("accepted_quote_id") or "")) or {}
    notify([str(quote.get("designer_id") or "")], {"type": "plan_request", "request_id": request_id, "event": "completed"})
    _audit(str(user.id), "request_completed", "plan_request", request_id)
    out = _public_request({**row, "status": "completed", "completed_at": now}, quotes=_quotes_for(request_id, reveal=True))
    out["reviewed"] = False
    return out


@router.get("/plan-requests/engaged")
def engaged_requests(user=Depends(current_user)):
    """Requests where this designer's quote was accepted."""
    quotes = store().select("plan_quotes", {"designer_id": str(user.id), "status": "accepted"}, limit=200)
    ids = sorted({str(q.get("request_id")) for q in quotes})
    rows = store().select("plan_requests", within=("id", ids), order="created_at", desc=True, limit=200) if ids else []
    people = store().profiles(sorted({str(r.get("buyer_id")) for r in rows}))
    out = []
    for r in rows:
        item = _public_request(r)
        buyer = people.get(str(r.get("buyer_id"))) or {}
        item["buyer_name"] = buyer.get("full_name") or buyer.get("username") or ""
        item["buyer_phone"] = buyer.get("phone") or ""
        out.append(item)
    return {"items": out}


# ---------------------------------------------------------------- saved designers


@router.post("/designers/{designer_id}/save")
def save_designer(designer_id: str, request: Request, payload: dict = Body(default={}), user=Depends(current_user)):
    if not store().get("designer_profiles", designer_id):
        raise HTTPException(status_code=404, detail="Designer not found")
    gate("save", request, user)
    on = payload.get("on", True) is not False
    exists = store().select("designer_saves", {"designer_id": designer_id, "user_id": str(user.id)}, limit=1)
    if on and not exists:
        try:
            store().insert("designer_saves", {"designer_id": designer_id, "user_id": str(user.id)})
        except Exception:
            pass  # a parallel save won the unique index
    elif not on and exists:
        store().delete("designer_saves", {"designer_id": designer_id, "user_id": str(user.id)})
    return {"saved": on}


@router.get("/designers-saved")
def saved_designers(user=Depends(current_user)):
    rows = store().select("designer_saves", {"user_id": str(user.id)}, order="created_at", desc=True, limit=200)
    ids = [str(r.get("designer_id")) for r in rows]
    cards = _sellers(ids)
    return {"items": [cards[i] for i in ids if i in cards]}


@router.get("/plans-saved")
def saved_plans(user=Depends(current_user)):
    from app.plans.api import _decorate

    rows = store().select("plan_saves", {"user_id": str(user.id)}, order="created_at", desc=True, limit=200)
    ids = [str(r.get("plan_id")) for r in rows]
    plans = store().select("plans", {"status": "published"}, within=("id", ids), limit=200) if ids else []
    order = {pid: i for i, pid in enumerate(ids)}
    return {"items": sorted(_decorate(plans), key=lambda p: order.get(str(p.get("id")), 0))}
