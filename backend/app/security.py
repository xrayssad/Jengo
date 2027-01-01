import json
import os
import re
import time
from collections import defaultdict

from fastapi import Header, HTTPException
from supabase import create_client

USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,20}$")
META_RE = re.compile(r"\n*<!--jengo:(.*?)-->\s*$", re.S)
QTY_RE = re.compile(r"^\[\[qty:([0-9.]+)\]\]\s*")
REVIEW_RE = re.compile(r"\[\[review:(\d+):(.*?)\]\]\s*$", re.S)
COMMISSION_RE = re.compile(r"\[\[commission:([^:\]]*):([^:\]]*)\]\]")

LOGIN_ERROR = "Username or password is incorrect"


def load_env():
    url = os.environ["SUPABASE_URL"]
    anon = os.environ["SUPABASE_ANON_KEY"]
    service = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    return url, anon, service


_db_client = None
_anon_client = None


def db():
    global _db_client
    if _db_client is None:
        url, _, service = load_env()
        _db_client = create_client(url, service)
    return _db_client


def anon():
    global _anon_client
    if _anon_client is None:
        url, key, _ = load_env()
        _anon_client = create_client(url, key)
    return _anon_client


def current_user(authorization: str | None = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Log in first")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Log in first")
    try:
        res = anon().auth.get_user(token)
    except Exception:
        raise HTTPException(status_code=401, detail="Session expired")
    user = getattr(res, "user", None)
    if not user:
        raise HTTPException(status_code=401, detail="Session expired")
    assert_active_account(user)
    return user


def profile_of(user_id: str) -> dict | None:
    res = db().table("profiles").select("*").eq("id", user_id).limit(1).execute()
    rows = res.data or []
    return rows[0] if rows else None


def profile_role(profile: dict | None) -> str:
    raw = str((profile or {}).get("role") or "").strip().lower()
    if raw == "admin" or (profile or {}).get("is_admin") is True:
        return "admin"
    return "user"


def is_admin_profile(profile: dict | None) -> bool:
    return profile_role(profile) == "admin"


def is_admin(user_id: str) -> bool:
    return is_admin_profile(profile_of(user_id))


def require_admin(user):
    if not is_admin(user.id):
        raise HTTPException(status_code=403, detail="Admins only")
    return user


def _meta_of(user) -> dict:
    meta = getattr(user, "user_metadata", None) or {}
    return meta if isinstance(meta, dict) else {}


def account_status(profile: dict | None, user=None) -> str:
    raw = str((profile or {}).get("status") or "").strip().lower()
    if raw == "suspended":
        return "suspended"
    meta = _meta_of(user) if user is not None else {}
    if str(meta.get("account_status") or "").strip().lower() == "suspended":
        return "suspended"
    return "active"


def assert_active_account(user):
    if account_status(profile_of(user.id), user) == "suspended":
        raise HTTPException(status_code=403, detail="Account is suspended")
    return user


def needs_username(profile: dict | None) -> bool:
    name = str((profile or {}).get("username") or "").strip()
    return not bool(USERNAME_RE.match(name))


def public_profile(user, token: str | None = None, refresh_token: str | None = None) -> dict:
    p = profile_of(user.id) or {}
    role = profile_role(p)
    email = getattr(user, "email", None) or p.get("email")
    if email and str(email).endswith("@simu.jengo.app"):
        email = None
    out = {
        "user_id": user.id,
        "email": email,
        "phone": getattr(user, "phone", None) or p.get("phone"),
        "username": p.get("username"),
        "full_name": p.get("full_name"),
        "role": role,
        "is_admin": role == "admin",
        "status": account_status(p, user),
        "needs_username": needs_username(p),
        "is_verified": badge_public(p)["is_verified"],
        "verified_type": badge_public(p)["verified_type"],
        "revoked_reason": p.get("revoked_reason") if p.get("revoked_at") and not p.get("is_verified") else None,
    }
    if token:
        out["access_token"] = token
    if refresh_token:
        out["refresh_token"] = refresh_token
    return out


def profile_from_session(user, session) -> dict:
    return public_profile(
        user,
        getattr(session, "access_token", None),
        getattr(session, "refresh_token", None),
    )


def split_desc(desc: str | None) -> tuple[str, dict]:
    text = desc or ""
    m = META_RE.search(text)
    if not m:
        return text, {}
    try:
        meta = json.loads(m.group(1))
        if not isinstance(meta, dict):
            meta = {}
    except Exception:
        meta = {}
    return text[: m.start()].rstrip(), meta


def with_meta(desc: str | None, extra: dict) -> str:
    clean, meta = split_desc(desc)
    meta.update({k: v for k, v in extra.items() if v is not None})
    if not meta:
        return clean
    return f"{clean}\n\n<!--jengo:{json.dumps(meta, separators=(',', ':'))}-->"


def _as_phones(val) -> list[str]:
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip()]
    if isinstance(val, str) and val.strip():
        return [p.strip() for p in val.replace(";", ",").split(",") if p.strip()]
    return []


def badge_public(profile: dict | None) -> dict:
    """Account tick only. Never includes document numbers or storage keys."""
    p = profile or {}
    on = bool(p.get("is_verified"))
    kind = p.get("verified_type")
    if kind not in ("individual", "business"):
        kind = None
    locked = str(p.get("verified_name") or "").strip().lower()
    shown = str(p.get("full_name") or "").strip().lower()
    if on and locked and shown and locked != shown:
        on = False
    if not on:
        kind = None
    return {"is_verified": on, "verified_type": kind}


_wide_profiles = True


def profiles_by_ids(ids: list[str]) -> dict[str, dict]:
    global _wide_profiles
    clean = [item for item in ids if item]
    if not clean:
        return {}
    if _wide_profiles:
        try:
            res = (
                db()
                .table("profiles")
                .select("id,username,full_name,is_verified,verified_type,verified_name,avatar_url,phone,status,created_at,revoked_at,revoked_reason")
                .in_("id", clean)
                .execute()
            )
            return {str(row.get("id")): row for row in (res.data or [])}
        except Exception as exc:
            msg = str(exc).lower()
            if "column" in msg or "schema cache" in msg or "pgrst204" in msg:
                _wide_profiles = False
            else:
                raise
    res = db().table("profiles").select("id,username,full_name").in_("id", clean).execute()
    return {str(row.get("id")): row for row in (res.data or [])}


def _owner_fields(profile: dict | None) -> dict:
    p = profile or {}
    badge = badge_public(p)
    return {
        "owner_username": str(p.get("username") or "").strip(),
        "owner_name": str(p.get("full_name") or "").strip(),
        "is_verified": badge["is_verified"],
        "verified_type": badge["verified_type"],
        "owner_verified": badge["is_verified"],
    }


PIN_STEP = 0.003  # about 330 m; the same grid as approximateCenter in frontend/src/lib/geo.ts
BLURRED = {"rooms-houses", "apartment_airbnb"}
_COORDS_IN_TEXT = re.compile(r"\s*\(-?\d+\.\d+,\s*-?\d+\.\d+\)")


def _hide_exact_pin(item: dict, raw_fit: dict, fit: dict) -> None:
    """Homes and stays show an area, unless the owner chose to show the exact place."""
    if item.get("category") not in BLURRED or raw_fit.get("show_exact") is True:
        return
    for key in ("lat", "lng"):
        try:
            item[key] = round(round(float(item[key]) / PIN_STEP) * PIN_STEP, 6)
        except (KeyError, TypeError, ValueError):
            item.pop(key, None)
    if item.get("location"):
        item["location"] = _COORDS_IN_TEXT.sub("", str(item["location"]))
    if fit.get("location_text"):
        fit["location_text"] = _COORDS_IN_TEXT.sub("", str(fit["location_text"]))


def decorate_listing(row: dict | None, owner: dict | None = None, *, lookup_owner: bool = True, reveal_plot: bool = False, reveal_pin: bool = False) -> dict | None:
    """Private places are hidden unless asked for: pass reveal_pin only for the owner or an admin."""
    if not row:
        return row
    item = dict(row)
    clean, meta = split_desc(item.get("description"))
    item["description"] = clean
    if not item.get("unit") and meta.get("unit"):
        item["unit"] = meta.get("unit")
    if item.get("stock") is None and meta.get("stock") is not None:
        item["stock"] = meta.get("stock")
    if item.get("category") == "vifaa" and not item.get("unit") and item.get("period"):
        item["unit"] = item.get("period")
    phones = _as_phones(item.get("phones")) or _as_phones(meta.get("phones"))
    if not phones:
        phones = _as_phones(item.get("phone")) or _as_phones(meta.get("phone"))
    item["phones"] = phones
    if owner is None and lookup_owner and item.get("owner_id"):
        owner = profile_of(str(item["owner_id"]))
    item.update(_owner_fields(owner))
    raw = item.get("views_count", item.get("views"))
    try:
        count = int(raw) if raw is not None and raw != "" else 0
    except (TypeError, ValueError):
        count = 0
    if count < 0:
        count = 0
    item["views_count"] = count
    item["views"] = count
    from app.categories import canonical_category
    from app.pricing import public_fit, quote_stay

    item["category"] = canonical_category(str(item.get("category") or ""))
    raw_fit = {}
    if isinstance(meta.get("fit"), dict):
        raw_fit.update(meta["fit"])
    if isinstance(item.get("attributes"), dict):
        raw_fit.update(item["attributes"])
    confirmed = item.get("last_confirmed_at")
    if confirmed and "last_confirmed_at" not in raw_fit:
        raw_fit["last_confirmed_at"] = confirmed
    if item.get("category") == "rooms-houses" and not raw_fit.get("property_type") and raw_fit.get("room_type"):
        raw_fit["property_type"] = raw_fit.get("room_type")
    for key in ("lat", "lng"):
        if item.get(key) is None and raw_fit.get(key) is not None:
            try:
                item[key] = float(raw_fit.get(key))
            except (TypeError, ValueError):
                pass
    fit = public_fit(str(item.get("category") or ""), raw_fit)
    if not reveal_plot:
        fit.pop("plot_number", None)
        fit.pop("block_number", None)
    if not reveal_pin:
        _hide_exact_pin(item, raw_fit, fit)
    if isinstance(item.get("attributes"), dict):
        # The stored copy repeats the pin and plot numbers. Callers read the cleaned lat, lng and fit.
        item["attributes"] = {k: v for k, v in item["attributes"].items() if k not in {"lat", "lng", "plot_number", "block_number", "location_text"}}
    if confirmed:
        fit["last_confirmed_at"] = str(confirmed)
    item["fit"] = fit
    item["move_in"] = quote_stay(str(item.get("category") or ""), item.get("price"), fit)["due"]
    return item


def decorate_listings(rows: list | None, *, reveal_plot: bool = False, reveal_pin: bool = False) -> list:
    items = [row for row in (rows or []) if row]
    ids: list[str] = []
    seen: set[str] = set()
    for row in items:
        oid = str(row.get("owner_id") or "")
        if oid and oid not in seen:
            seen.add(oid)
            ids.append(oid)
    owners: dict[str, dict] = {}
    if ids:
        owners = profiles_by_ids(ids)
    return [
        decorate_listing(row, owners.get(str(row.get("owner_id") or "")), lookup_owner=False, reveal_plot=reveal_plot, reveal_pin=reveal_pin)
        for row in items
    ]


def qty_from_booking(row: dict) -> float | None:
    if row.get("quantity") is not None:
        try:
            return float(row["quantity"])
        except (TypeError, ValueError):
            pass
    m = QTY_RE.match(row.get("message") or "")
    return float(m.group(1)) if m else None


def booking_message(raw: str | None) -> str:
    text = QTY_RE.sub("", raw or "")
    text = REVIEW_RE.sub("", text)
    text = COMMISSION_RE.sub("", text)
    return text.strip()


def review_from_booking(row: dict) -> dict | None:
    m = REVIEW_RE.search(row.get("message") or "")
    if not m:
        return None
    return {"rating": int(m.group(1)), "comment": m.group(2), "booking_id": row.get("id")}


def commission_from_booking(row: dict) -> dict:
    out = {
        "commission_amount": row.get("commission_amount"),
        "commission_rate": row.get("commission_rate"),
    }
    m = COMMISSION_RE.search(row.get("message") or "")
    if not m:
        return out
    if out["commission_amount"] is None and m.group(1):
        try:
            out["commission_amount"] = float(m.group(1))
        except ValueError:
            pass
    if out["commission_rate"] is None and m.group(2):
        try:
            out["commission_rate"] = float(m.group(2))
        except ValueError:
            pass
    return out


class RateGate:
    def __init__(self):
        self.hits: dict[str, list[float]] = defaultdict(list)

    def check(self, key: str, limit: int, window: int = 60, detail: str = "Try again later"):
        now = time.time()
        bucket = [t for t in self.hits[key] if now - t < window]
        if len(bucket) >= limit:
            raise HTTPException(status_code=429, detail=detail)
        bucket.append(now)
        self.hits[key] = bucket

    def touch(self, key: str):
        self.hits[key].append(time.time())


limiter = RateGate()
