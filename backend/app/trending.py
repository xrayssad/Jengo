"""Listings that many different people opened in the last seven days.

People are counted, not views, so reopening a listing does not lift it, and an old listing with
many past views does not stay on top. Owners and bots are never recorded (see trust.py).
"""

from __future__ import annotations

import logging
import time
from datetime import datetime, timedelta, timezone

from app.pricing import is_stale
from app.security import db, decorate_listings

log = logging.getLogger("uvicorn.error")
DAYS = 7
MIN_PEOPLE = 3  # fewer than this is chance, not a trend
CACHE_SECONDS = 300
PAGE = 1000  # the most rows PostgREST returns at once
MAX_PAGES = 10
_cache: tuple[float, dict[str, int]] | None = None


def _count_people() -> dict[str, int]:
    since = (datetime.now(timezone.utc).date() - timedelta(days=DAYS - 1)).isoformat()
    seen: dict[str, set[str]] = {}
    for page in range(MAX_PAGES):
        rows = (
            db().table("listing_views").select("listing_id,viewer_key").gte("day", since)
            .order("window_start", desc=True).order("id").range(page * PAGE, (page + 1) * PAGE - 1).execute().data
        ) or []
        for row in rows:
            seen.setdefault(str(row.get("listing_id")), set()).add(str(row.get("viewer_key")))
        if len(rows) < PAGE:
            break
    return {listing: len(people) for listing, people in seen.items()}


def people() -> dict[str, int]:
    """Cached: this endpoint is public and the count reads many rows."""
    global _cache
    if _cache and time.monotonic() - _cache[0] < CACHE_SECONDS:
        return _cache[1]
    counts = _count_people()
    _cache = (time.monotonic(), counts)
    return counts


def trending(limit: int = 8) -> list[dict]:
    try:
        counts = {listing: n for listing, n in people().items() if n >= MIN_PEOPLE}
        top = sorted(counts, key=lambda listing: -counts[listing])[:100]
        if not top:
            return []
        # Read fresh, so a hidden or rented listing leaves at once and not when the cache ends.
        rows = db().table("listings").select("*").in_("id", top).eq("status", "active").execute().data or []
    except Exception as exc:
        log.warning("trending failed: %s", type(exc).__name__)
        return []
    items = [item for item in decorate_listings(rows) if not is_stale(item)]
    for item in items:
        item["viewers_7d"] = counts[str(item["id"])]
    items.sort(key=lambda item: str(item.get("created_at") or ""), reverse=True)
    items.sort(key=lambda item: -item["viewers_7d"])
    return items[:limit]
