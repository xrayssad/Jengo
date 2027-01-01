"""Data and file access for Ramani.

`SupabaseStore` and `SupabaseFiles` are used in production. `MemoryStore` and
`MemoryFiles` keep everything in the process: tests and the local demo use them
so nothing reaches the production database or storage.
"""

from __future__ import annotations

import copy
import hashlib
import hmac
import math
import secrets
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

from app.plans import config as C


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Store:
    def select(self, table: str, eq: dict | None = None, *, within: tuple[str, list] | None = None, order: str | None = None, desc: bool = True, limit: int = 200) -> list[dict]:
        raise NotImplementedError

    def get(self, table: str, row_id: str) -> dict | None:
        rows = self.select(table, {"id": row_id}, limit=1)
        return rows[0] if rows else None

    def select_like(self, table: str, column: str, pattern: str, eq: dict | None = None, *, order: str | None = None, desc: bool = True, limit: int = 200) -> list[dict]:
        """SQL LIKE on one text column (% is the only wildcard used)."""
        raise NotImplementedError

    def insert(self, table: str, row: dict) -> dict:
        raise NotImplementedError

    def update(self, table: str, row_id: str, patch: dict) -> dict | None:
        raise NotImplementedError

    def delete(self, table: str, eq: dict) -> None:
        raise NotImplementedError

    # Counters and limits below must be atomic: each one is a single database statement
    # (see backend/scripts/plans_hardening.sql) or runs under the memory store's lock.

    def record_view(self, plan_id: str, viewer_key: str, window_minutes: int) -> tuple[bool, int]:
        """Count one view per viewer per time window. Returns (counted, views_count)."""
        raise NotImplementedError

    def set_saved(self, plan_id: str, user_id: str, on: bool) -> tuple[bool, int]:
        """Idempotent save. Returns (changed, saves_count)."""
        raise NotImplementedError

    def record_inquiry(self, plan_id: str, seller_id: str, buyer_id: str, channel: str, message: str) -> tuple[bool, int]:
        """One inquiry per buyer, plan, channel and day. Returns (counted, inquiries_count)."""
        raise NotImplementedError

    def take_download(self, table: str, file_id: str, limit: int) -> tuple[bool, int]:
        """Use one download if under the limit. Returns (allowed, remaining)."""
        raise NotImplementedError

    def transition(self, table: str, row_id: str, from_statuses: set[str], patch: dict) -> dict | None:
        """Update the row only if its status is one of from_statuses, in one statement.
        Returns the new row, or None when the status had already moved on."""
        raise NotImplementedError

    def throttle(self, key: str, limit: int, seconds: int) -> tuple[bool, int]:
        """Fixed-window counter shared by every process. Returns (allowed, retry_after_seconds)."""
        raise NotImplementedError

    def is_admin(self, user_id: str) -> bool:
        raise NotImplementedError

    def profiles(self, ids: list[str]) -> dict[str, dict]:
        raise NotImplementedError


class Files:
    def put(self, bucket: str, path: str, data: bytes, mime: str) -> None:
        raise NotImplementedError

    def public_url(self, bucket: str, path: str) -> str:
        raise NotImplementedError

    def sign(self, bucket: str, path: str, seconds: int) -> str | None:
        raise NotImplementedError

    def get(self, bucket: str, path: str) -> bytes | None:
        """Server-side read, used only to re-scan a stored file."""
        raise NotImplementedError

    def remove(self, bucket: str, path: str) -> None:
        raise NotImplementedError


# ---------------------------------------------------------------- memory


def window_start(now: datetime, seconds: int) -> datetime:
    epoch = math.floor(now.timestamp() / seconds) * seconds
    return datetime.fromtimestamp(epoch, tz=timezone.utc)


class MemoryStore(Store):
    def __init__(self):
        self.tables: dict[str, list[dict]] = {}
        self.admins: set[str] = set()
        self.people: dict[str, dict] = {}
        self.lock = threading.RLock()
        self.clock = lambda: datetime.now(timezone.utc)

    def select_like(self, table, column, pattern, eq=None, *, order=None, desc=True, limit=200):
        import re

        rx = re.compile("^" + ".*".join(re.escape(part) for part in pattern.split("%")) + "$", re.S)
        rows = [r for r in self.select(table, eq, order=order, desc=desc, limit=100000) if rx.match(str(r.get(column) or ""))]
        return rows[:limit]

    def _find(self, table: str, row_id: str) -> dict | None:
        return next((r for r in self._rows(table) if r.get("id") == row_id), None)

    def _add(self, table: str, row: dict) -> dict:
        item = copy.deepcopy(row)
        item.setdefault("id", str(uuid.uuid4()))
        item.setdefault("created_at", now_iso())
        self._rows(table).append(item)
        return item

    def record_view(self, plan_id, viewer_key, window_minutes):
        with self.lock:
            start = window_start(self.clock(), max(1, window_minutes) * 60).isoformat()
            marks = self._rows("plan_view_marks")
            if any(m["plan_id"] == plan_id and m["viewer_key"] == viewer_key and m["window_start"] == start for m in marks):
                return False, int((self._find("plans", plan_id) or {}).get("views_count") or 0)
            marks.append({"plan_id": plan_id, "viewer_key": viewer_key, "window_start": start})
            plan = self._find("plans", plan_id)
            if plan is None:
                return False, 0
            plan["views_count"] = int(plan.get("views_count") or 0) + 1
            return True, plan["views_count"]

    def set_saved(self, plan_id, user_id, on):
        with self.lock:
            plan = self._find("plans", plan_id)
            if plan is None:
                return False, 0
            saves = self._rows("plan_saves")
            exists = any(r["plan_id"] == plan_id and r["user_id"] == user_id for r in saves)
            changed = False
            if on and not exists:
                self._add("plan_saves", {"plan_id": plan_id, "user_id": user_id})
                plan["saves_count"] = int(plan.get("saves_count") or 0) + 1
                changed = True
            elif not on and exists:
                self.tables["plan_saves"] = [r for r in saves if not (r["plan_id"] == plan_id and r["user_id"] == user_id)]
                plan["saves_count"] = max(0, int(plan.get("saves_count") or 0) - 1)
                changed = True
            return changed, int(plan.get("saves_count") or 0)

    def record_inquiry(self, plan_id, seller_id, buyer_id, channel, message):
        with self.lock:
            plan = self._find("plans", plan_id)
            if plan is None:
                return False, 0
            day = self.clock().date().isoformat()
            rows = self._rows("plan_inquiries")
            same = next((r for r in rows if r["plan_id"] == plan_id and r["buyer_id"] == buyer_id and r["channel"] == channel and r.get("day") == day), None)
            if same is not None:
                if message:
                    same["message"] = message
                return False, int(plan.get("inquiries_count") or 0)
            self._add("plan_inquiries", {"plan_id": plan_id, "seller_id": seller_id, "buyer_id": buyer_id, "channel": channel, "message": message, "status": "new", "day": day})
            plan["inquiries_count"] = int(plan.get("inquiries_count") or 0) + 1
            return True, plan["inquiries_count"]

    def take_download(self, table, file_id, limit):
        with self.lock:
            row = self._find(table, file_id)
            if row is None:
                return False, 0
            used = int(row.get("downloads") or 0)
            if used >= limit:
                return False, 0
            row["downloads"] = used + 1
            return True, limit - used - 1

    def transition(self, table, row_id, from_statuses, patch):
        with self.lock:
            row = self._find(table, row_id)
            if row is None or row.get("status") not in from_statuses:
                return None
            row.update(copy.deepcopy(patch))
            return copy.deepcopy(row)

    def throttle(self, key, limit, seconds):
        with self.lock:
            now = self.clock()
            start = window_start(now, seconds)
            rows = self._rows("plan_throttle")
            row = next((r for r in rows if r["key"] == key and r["window_start"] == start), None)
            if row is None:
                # Cleanup of old windows, as the SQL function does.
                cutoff = now - timedelta(days=2)
                self.tables["plan_throttle"] = rows = [r for r in rows if r["window_start"] >= cutoff]
                row = {"key": key, "window_start": start, "hits": 0}
                rows.append(row)
            row["hits"] += 1
            retry = max(1, int((start + timedelta(seconds=seconds) - now).total_seconds()))
            return row["hits"] <= limit, retry

    def _rows(self, table: str) -> list[dict]:
        return self.tables.setdefault(table, [])

    def select(self, table, eq=None, *, within=None, order=None, desc=True, limit=200):
        with self.lock:
            rows = [r for r in self._rows(table) if all(r.get(k) == v for k, v in (eq or {}).items())]
            if within:
                column, values = within
                allowed = set(values)
                rows = [r for r in rows if r.get(column) in allowed]
            if order:
                rows.sort(key=lambda r: (r.get(order) is None, r.get(order) if r.get(order) is not None else ""), reverse=desc)
            return [copy.deepcopy(r) for r in rows[:limit]]

    def insert(self, table, row):
        with self.lock:
            return copy.deepcopy(self._add(table, row))

    def update(self, table, row_id, patch):
        with self.lock:
            for row in self._rows(table):
                if row.get("id") == row_id:
                    row.update(copy.deepcopy(patch))
                    return copy.deepcopy(row)
        return None

    def delete(self, table, eq):
        with self.lock:
            self.tables[table] = [r for r in self._rows(table) if not all(r.get(k) == v for k, v in eq.items())]

    def is_admin(self, user_id):
        return user_id in self.admins

    def profiles(self, ids):
        return {i: copy.deepcopy(self.people[i]) for i in ids if i in self.people}


class MemoryFiles(Files):
    """Mock storage. Signed links carry an expiry and an HMAC, like real storage links."""

    def __init__(self):
        self.objects: dict[tuple[str, str], tuple[bytes, str]] = {}
        self.secret = secrets.token_bytes(32)
        self.clock = time.time
        self.base = "https://mock.storage"

    def _token(self, bucket: str, path: str, expires: int) -> str:
        return hmac.new(self.secret, f"{bucket}/{path}:{expires}".encode(), hashlib.sha256).hexdigest()

    def open_signed(self, url: str) -> bytes | None:
        """What storage would serve for this link: the bytes, or None when expired or forged."""
        parsed = urlparse(url)
        marker = "/signed/"
        if marker not in parsed.path:
            return None
        bucket, _, path = parsed.path.split(marker, 1)[1].partition("/")
        query = parse_qs(parsed.query)
        try:
            expires = int((query.get("expires") or ["0"])[0])
        except ValueError:
            return None
        token = (query.get("token") or [""])[0]
        if expires < self.clock() or not hmac.compare_digest(token, self._token(bucket, path, expires)):
            return None
        found = self.objects.get((bucket, path))
        return found[0] if found else None

    def open_public(self, bucket: str, path: str) -> bytes | None:
        if bucket != C.PUBLIC_BUCKET:
            return None
        found = self.objects.get((bucket, path))
        return found[0] if found else None

    def put(self, bucket, path, data, mime):
        if (bucket, path) in self.objects:
            raise ValueError("exists")
        self.objects[(bucket, path)] = (data, mime)

    def public_url(self, bucket, path):
        if bucket != C.PUBLIC_BUCKET:
            raise ValueError("private bucket has no public url")
        return f"{self.base}/public/{bucket}/{path}"

    def sign(self, bucket, path, seconds):
        if (bucket, path) not in self.objects:
            return None
        expires = int(self.clock()) + int(seconds)
        return f"{self.base}/signed/{bucket}/{path}?expires={expires}&token={self._token(bucket, path, expires)}"

    def get(self, bucket, path):
        found = self.objects.get((bucket, path))
        return found[0] if found else None

    def remove(self, bucket, path):
        self.objects.pop((bucket, path), None)


# ---------------------------------------------------------------- supabase


ADMIN_QUEUES = {"designer_registrations", "plan_reports", "plan_files", "plan_request_files"}


def _tell_admins() -> None:
    from app import admin_inbox

    admin_inbox.ping()


class SupabaseStore(Store):
    def _db(self):
        from app.security import db

        return db()

    def select(self, table, eq=None, *, within=None, order=None, desc=True, limit=200):
        query = self._db().table(table).select("*")
        for key, value in (eq or {}).items():
            query = query.eq(key, value)
        if within:
            column, values = within
            if not values:
                return []
            query = query.in_(column, list(values))
        if order:
            query = query.order(order, desc=desc)
        return list(query.limit(limit).execute().data or [])

    def select_like(self, table, column, pattern, eq=None, *, order=None, desc=True, limit=200):
        query = self._db().table(table).select("*").like(column, pattern)
        for key, value in (eq or {}).items():
            query = query.eq(key, value)
        if order:
            query = query.order(order, desc=desc)
        return list(query.limit(limit).execute().data or [])

    def insert(self, table, row):
        res = self._db().table(table).insert(row).execute()
        rows = res.data or []
        if table in ADMIN_QUEUES:
            _tell_admins()
        return rows[0] if rows else row

    def update(self, table, row_id, patch):
        res = self._db().table(table).update(patch).eq("id", row_id).execute()
        rows = res.data or []
        if table in ADMIN_QUEUES:
            _tell_admins()
        return rows[0] if rows else None

    def delete(self, table, eq):
        query = self._db().table(table).delete()
        for key, value in eq.items():
            query = query.eq(key, value)
        query.execute()

    def is_admin(self, user_id):
        from app.security import is_admin

        return is_admin(user_id)

    def _rpc(self, name: str, params: dict) -> dict:
        res = self._db().rpc(name, params).execute()
        data = res.data
        row = data[0] if isinstance(data, list) and data else data
        if not isinstance(row, dict):
            raise RuntimeError(f"{name} returned no row")
        return row

    def record_view(self, plan_id, viewer_key, window_minutes):
        row = self._rpc("plan_record_view", {"p_plan": plan_id, "p_viewer": viewer_key, "p_window_minutes": window_minutes})
        return bool(row.get("counted")), int(row.get("views_count") or 0)

    def set_saved(self, plan_id, user_id, on):
        row = self._rpc("plan_set_saved", {"p_plan": plan_id, "p_user": user_id, "p_on": bool(on)})
        return bool(row.get("changed")), int(row.get("saves_count") or 0)

    def record_inquiry(self, plan_id, seller_id, buyer_id, channel, message):
        row = self._rpc(
            "plan_record_inquiry",
            {"p_plan": plan_id, "p_seller": seller_id, "p_buyer": buyer_id, "p_channel": channel, "p_message": message},
        )
        return bool(row.get("counted")), int(row.get("inquiries_count") or 0)

    def take_download(self, table, file_id, limit):
        row = self._rpc("plan_take_download", {"p_table": table, "p_file": file_id, "p_limit": limit})
        return bool(row.get("allowed")), int(row.get("remaining") or 0)

    def transition(self, table, row_id, from_statuses, patch):
        res = self._db().table(table).update(patch).eq("id", row_id).in_("status", sorted(from_statuses)).execute()
        rows = res.data or []
        if rows and table == "plan_orders" and "disputed" in {*from_statuses, patch.get("status")}:
            _tell_admins()
        return rows[0] if rows else None

    def throttle(self, key, limit, seconds):
        row = self._rpc("plan_throttle_hit", {"p_key": key, "p_limit": limit, "p_seconds": seconds})
        return bool(row.get("allowed")), int(row.get("retry_after") or 1)

    def profiles(self, ids):
        from app.security import profiles_by_ids

        return profiles_by_ids(ids)


class SupabaseFiles(Files):
    def _bucket(self, name: str):
        from app.security import db

        return db().storage.from_(name)

    def _ensure(self, bucket: str):
        from app.security import db

        public = bucket == C.PUBLIC_BUCKET
        limit = C.MAX_IMAGE_BYTES if public else C.MAX_DELIVERABLE_BYTES
        try:
            db().storage.create_bucket(bucket, options={"public": public, "file_size_limit": str(limit)})
        except Exception:
            pass

    def put(self, bucket, path, data, mime):
        try:
            self._bucket(bucket).upload(path, data, file_options={"content-type": mime, "upsert": "false"})
        except Exception as exc:
            msg = str(exc).lower()
            if "bucket" not in msg and "not found" not in msg:
                raise
            self._ensure(bucket)
            self._bucket(bucket).upload(path, data, file_options={"content-type": mime, "upsert": "false"})

    def public_url(self, bucket, path):
        if bucket != C.PUBLIC_BUCKET:
            raise ValueError("private bucket has no public url")
        url = self._bucket(bucket).get_public_url(path)
        if isinstance(url, dict):
            url = url.get("publicUrl") or ""
        return str(url or "")

    def sign(self, bucket, path, seconds):
        try:
            signed = self._bucket(bucket).create_signed_url(path, seconds)
        except Exception:
            return None
        payload = signed if isinstance(signed, dict) else getattr(signed, "data", None) or {}
        if not isinstance(payload, dict):
            return None
        return payload.get("signedURL") or payload.get("signed_url") or payload.get("signedUrl")

    def get(self, bucket, path):
        try:
            return bytes(self._bucket(bucket).download(path))
        except Exception:
            return None

    def remove(self, bucket, path):
        try:
            self._bucket(bucket).remove([path])
        except Exception:
            pass


_state: dict = {"store": None, "files": None}


def use(store: Store | None = None, files: Files | None = None) -> None:
    """Swap the backends. Tests and the local demo call this before any request."""
    if store is not None:
        _state["store"] = store
    if files is not None:
        _state["files"] = files


def store() -> Store:
    if _state["store"] is None:
        _state["store"] = SupabaseStore()
    return _state["store"]


def files() -> Files:
    if _state["files"] is None:
        _state["files"] = SupabaseFiles()
    return _state["files"]
