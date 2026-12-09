"""Shared rate limits for Ramani.

Counts live in the database (plan_throttle, see scripts/plans_hardening.sql) so every API
process and every restart sees the same numbers. If that table is not reachable the
in-process limiter is used for that request and a warning is logged.
"""

from __future__ import annotations

import logging
import math

from fastapi import HTTPException, Request

from app.plans import config as C
from app.plans.store import store
from app.security import limiter

log = logging.getLogger("jengo.plans")

RATE_LIMITED = "rate_limited"


def client_ip(request: Request | None) -> str:
    if request is None or request.client is None:
        return "unknown"
    return request.client.host or "unknown"


def _hit(key: str, limit: int, seconds: int) -> tuple[bool, int]:
    try:
        return store().throttle(key, limit, seconds)
    except Exception:
        log.warning("plan throttle store unavailable; using the in-process limiter")
        try:
            limiter.check(key, limit, seconds)
            return True, 0
        except HTTPException:
            return False, seconds


def gate(action: str, request: Request | None, user=None) -> None:
    """Raise 429 when the user or their IP address passed the limit for this action."""
    per_user, per_ip, window = C.RATE_LIMITS[action]
    checks = []
    if user is not None:
        checks.append((f"plans:{action}:u:{user.id}", per_user))
    checks.append((f"plans:{action}:ip:{client_ip(request)}", per_ip))
    for key, limit in checks:
        allowed, retry = _hit(key, limit, window)
        if not allowed:
            minutes = max(1, math.ceil(retry / 60))
            raise HTTPException(
                status_code=429,
                detail=f"Too many attempts. Try again in {minutes} min",
                headers={"Retry-After": str(max(1, retry))},
            )
