"""Data and file access for Ramani.

`SupabaseStore` and `SupabaseFiles` are used in production. `MemoryStore` and
`MemoryFiles` keep everything in the process: tests and the local demo use them
so nothing reaches the production database or storage.
"""

from __future__ import annotations

import copy
import threading
import uuid
from datetime import datetime, timezone

from app.plans import config as C


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class Store:
    def select(self, table: str, eq: dict | None = None, *, within: tuple[str, list] | None = None, order: str | None = None, desc: bool = True, limit: int = 200) -> list[dict]:
        raise NotImplementedError

    def get(self, table: str, row_id: str) -> dict | None:
        rows = self.select(table, {"id": row_id}, limit=1)
        return rows[0] if rows else None

    def insert(self, table: str, row: dict) -> dict:
        raise NotImplementedError

    def update(self, table: str, row_id: str, patch: dict) -> dict | None:
        raise NotImplementedError

    def delete(self, table: str, eq: dict) -> None:
        raise NotImplementedError

    def bump(self, table: str, row_id: str, column: str, by: int = 1) -> int:
        row = self.get(table, row_id) or {}
        value = max(0, int(row.get(column) or 0) + by)
        self.update(table, row_id, {column: value})
        return value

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

    def remove(self, bucket: str, path: str) -> None:
        raise NotImplementedError


# ---------------------------------------------------------------- memory


class MemoryStore(Store):
    def __init__(self):
        self.tables: dict[str, list[dict]] = {}
        self.admins: set[str] = set()
        self.people: dict[str, dict] = {}
        self.lock = threading.Lock()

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
            item = copy.deepcopy(row)
            item.setdefault("id", str(uuid.uuid4()))
            item.setdefault("created_at", now_iso())
            self._rows(table).append(item)
            return copy.deepcopy(item)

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
    def __init__(self):
        self.objects: dict[tuple[str, str], tuple[bytes, str]] = {}

    def put(self, bucket, path, data, mime):
        if (bucket, path) in self.objects:
            raise ValueError("exists")
        self.objects[(bucket, path)] = (data, mime)

    def public_url(self, bucket, path):
        if bucket != C.PUBLIC_BUCKET:
            raise ValueError("private bucket has no public url")
        return f"https://mock.storage/public/{bucket}/{path}"

    def sign(self, bucket, path, seconds):
        if (bucket, path) not in self.objects:
            return None
        return f"https://mock.storage/signed/{bucket}/{path}?expires={seconds}"

    def remove(self, bucket, path):
        self.objects.pop((bucket, path), None)


# ---------------------------------------------------------------- supabase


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

    def insert(self, table, row):
        res = self._db().table(table).insert(row).execute()
        rows = res.data or []
        return rows[0] if rows else row

    def update(self, table, row_id, patch):
        res = self._db().table(table).update(patch).eq("id", row_id).execute()
        rows = res.data or []
        return rows[0] if rows else None

    def delete(self, table, eq):
        query = self._db().table(table).delete()
        for key, value in eq.items():
            query = query.eq(key, value)
        query.execute()

    def is_admin(self, user_id):
        from app.security import is_admin

        return is_admin(user_id)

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
