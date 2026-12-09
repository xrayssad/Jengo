"""Pure rules for Ramani: validation, readiness, plot fit, filters and search.

Nothing here touches the database or storage, so it is easy to test.
"""

from __future__ import annotations

import re
import unicodedata
from datetime import date

from app.plans import config as C


class Invalid(ValueError):
    """A field failed validation. `field` names it for the client."""

    def __init__(self, field: str, message: str):
        super().__init__(message)
        self.field = field
        self.message = message


# ---------------------------------------------------------------- primitives


def text(value, limit: int) -> str:
    if value is None:
        return ""
    clean = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", str(value)).strip()
    return clean[:limit]


def number(value, low: float = 0, high: float = 1e12) -> float | None:
    if value is None or value == "":
        return None
    try:
        n = float(value)
    except (TypeError, ValueError):
        return None
    if n != n or n < low or n > high:
        return None
    return round(n, 2)


def count(value, low: int = 0, high: int = 100) -> int | None:
    n = number(value, low, high)
    return int(n) if n is not None else None


def money(value) -> int | None:
    n = number(value, 0, 1e13)
    return int(round(n)) if n is not None else None


def choice(value, allowed) -> str:
    raw = str(value or "").strip()
    return raw if raw in allowed else ""


def choices(value, allowed, limit: int = 20) -> list[str]:
    if not isinstance(value, list):
        return []
    out: list[str] = []
    for item in value:
        raw = str(item or "").strip()
        if raw in allowed and raw not in out:
            out.append(raw)
        if len(out) >= limit:
            break
    return out


def iso_date(value) -> str:
    raw = str(value or "").strip()[:10]
    try:
        return date.fromisoformat(raw).isoformat()
    except ValueError:
        return ""


def plan_code(seed: str) -> str:
    """Short human code such as RM-4F7K2. Derived from the id so it is stable."""
    alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    digits = re.sub(r"[^0-9a-f]", "", seed.lower()) or "0"
    n = int(digits[:12], 16)
    out = ""
    for _ in range(5):
        out += alphabet[n % len(alphabet)]
        n //= len(alphabet)
    return f"RM-{out}"


# ---------------------------------------------------------------- plans

CORE_NUMBERS = {
    "floors": (1, 10, True),
    "bedrooms": (0, 30, True),
    "bathrooms": (0, 30, True),
    "toilets": (0, 30, True),
    "built_area_m2": (10, 20000, False),
    "footprint_w": (2, 500, False),
    "footprint_d": (2, 500, False),
    "min_plot_w": (2, 1000, False),
    "min_plot_d": (2, 1000, False),
    "min_plot_area": (10, 1000000, False),
    "ceiling_height": (2, 8, False),
}


def clean_signers(raw) -> dict:
    src = raw if isinstance(raw, dict) else {}
    out: dict = {}
    for key, limit in (
        ("architect_name", 120),
        ("architect_aqrb", 40),
        ("engineer_name", 120),
        ("engineer_erb", 40),
        ("surveyor_name", 120),
        ("surveyor_reg", 40),
    ):
        value = text(src.get(key), limit)
        if value:
            out[key] = value
    valid = iso_date(src.get("architect_valid_until"))
    if valid:
        out["architect_valid_until"] = valid
    return out


def clean_package(raw, index: int) -> dict:
    src = raw if isinstance(raw, dict) else {}
    name = text(src.get("name"), 60)
    price = money(src.get("price"))
    license_type = choice(src.get("license"), C.LICENSES)
    if not name:
        raise Invalid(f"packages.{index}.name", "Name the package")
    if price is None:  # 0 is a free package
        raise Invalid(f"packages.{index}.price", "Enter a price")
    if not license_type:
        raise Invalid(f"packages.{index}.license", "Choose a licence")
    out = {
        "name": name,
        "price": price,
        "license": license_type,
        "formats": choices(src.get("formats"), C.FORMATS),
        "modifications": bool(src.get("modifications")),
        "revisions": count(src.get("revisions"), 0, 20) or 0,
        "delivery_days": count(src.get("delivery_days"), 0, 365) or 0,
    }
    if src.get("id"):
        out["id"] = text(src.get("id"), 64)
    return out


def clean_service(raw) -> dict | None:
    if not isinstance(raw, dict) or not raw.get("offered"):
        return None
    price = money(raw.get("price_from"))
    if raw.get("quote") or not price:
        return {"offered": True, "quote": True}
    return {"offered": True, "price_from": price}


def clean_declarations(raw) -> dict:
    src = raw if isinstance(raw, dict) else {}
    out = {
        "author": src.get("author") is True,
        "not_copied": src.get("not_copied") is True,
        "no_third_party": src.get("no_third_party") is True,
        "terms": src.get("terms") is True,
    }
    reg = text(src.get("copyright_reg"), 40)
    if reg:
        out["copyright_reg"] = reg
    return out


def clean_plan(raw: dict | None) -> dict:
    """Normalise a draft. Unknown keys are dropped; nothing is required yet."""
    src = raw if isinstance(raw, dict) else {}
    out: dict = {
        "title": text(src.get("title"), 90),
        "description": text(src.get("description"), 3000),
        "style": choice(src.get("style"), C.STYLES),
        "readiness": choice(src.get("readiness"), C.READINESS) or "concept",
    }
    for key, (low, high, whole) in CORE_NUMBERS.items():
        value = count(src.get(key), int(low), int(high)) if whole else number(src.get(key), low, high)
        out[key] = value
    if out["min_plot_area"] is None and out["min_plot_w"] and out["min_plot_d"]:
        out["min_plot_area"] = round(out["min_plot_w"] * out["min_plot_d"], 2)
    low = money(src.get("cost_low"))
    high = money(src.get("cost_high"))
    if low is not None and high is not None and high < low:
        low, high = high, low
    out["cost_low"] = low
    out["cost_high"] = high
    attrs: dict = {
        "staff_quarters": bool(src.get("staff_quarters")),
        "roof_type": choice(src.get("roof_type"), C.ROOF_TYPES),
        "foundation_type": choice(src.get("foundation_type"), C.FOUNDATION_TYPES),
        "structure_type": choice(src.get("structure_type"), C.STRUCTURE_TYPES),
        "features": [text(f, 40) for f in (src.get("features") or [])[:20] if text(f, 40)]
        if isinstance(src.get("features"), list)
        else [],
        "finish_level": choice(src.get("finish_level"), C.FINISH_LEVELS),
        "cost_basis": "per_m2",
        "cost_assumptions": text(src.get("cost_assumptions"), 600),
        "included": {
            key: bool((src.get("included") or {}).get(key)) if isinstance(src.get("included"), dict) else False
            for key in C.INCLUDED
        },
        "formats": choices(src.get("formats"), C.FORMATS),
        "sheet_size": choice(src.get("sheet_size"), C.SHEET_SIZES),
        "scale": text(src.get("scale"), 20),
        "metric": src.get("metric") is not False,
        "signers": clean_signers(src.get("signers")),
        "seller": clean_seller(src.get("seller")),
        "declarations": clean_declarations(src.get("declarations")),
        "services": {
            key: value
            for key, value in (
                ("adaptation", clean_service((src.get("services") or {}).get("adaptation") if isinstance(src.get("services"), dict) else None)),
                ("modification", clean_service((src.get("services") or {}).get("modification") if isinstance(src.get("services"), dict) else None)),
            )
            if value
        },
    }
    out["attributes"] = attrs
    raw_packages = src.get("packages")
    if isinstance(raw_packages, list):
        out["packages"] = [clean_package(p, i) for i, p in enumerate(raw_packages[: C.MAX_PACKAGES])]
    return out


def registration_level(row: dict | None, today: date | None = None) -> str:
    """none, declared (entered by the seller, waiting or verified) or verified (by an admin, not expired)."""
    state = registration_state(row, today)
    if state == "verified":
        return "verified"
    if state == "pending":
        return "declared"
    return "none"


def _level(value) -> str:
    if isinstance(value, bool):
        return "verified" if value else "none"
    return value if value in C.REGISTRATION_LEVELS else "none"


def readiness_allowed(readiness: str, seller_level) -> bool:
    """PLAN_READINESS_RULES: concept needs nothing, a developed design a declared registration,
    permit-ready and construction sets a verified one. Accepts a level or the old verified flag."""
    need = C.PLAN_READINESS_RULES.get(readiness, "verified")
    have = _level(seller_level)
    return C.REGISTRATION_LEVELS.index(have) >= C.REGISTRATION_LEVELS.index(need)


def publish_problems(plan: dict, packages: list[dict], *, has_cover: bool, seller_verified: bool = False, seller_level: str | None = None, today: date | None = None) -> list[str]:
    """Everything that blocks publishing, as field names. Empty means ready."""
    today = today or date.today()
    level = seller_level or ("verified" if seller_verified else "none")
    problems: list[str] = []
    if len(plan.get("title") or "") < 5:
        problems.append("title")
    if len(plan.get("description") or "") < 20:
        problems.append("description")
    if not plan.get("style"):
        problems.append("style")
    for key in ("floors", "bedrooms", "bathrooms", "built_area_m2"):
        if plan.get(key) in (None, ""):
            problems.append(key)
    if not (plan.get("footprint_w") and plan.get("footprint_d")) and not (plan.get("min_plot_w") and plan.get("min_plot_d")):
        problems.append("footprint")
    attrs = plan.get("attributes") or {}
    included = attrs.get("included") or {}
    if not any(included.values()):
        problems.append("included")
    if not packages:
        problems.append("packages")
    readiness = plan.get("readiness") or "concept"
    if readiness not in C.READINESS:
        problems.append("readiness")
    elif not readiness_allowed(readiness, level):
        problems.append("readiness_unverified")
    if readiness in C.SIGNED_READINESS:
        signers = attrs.get("signers") or {}
        for key in ("architect_name", "architect_aqrb", "architect_valid_until", "engineer_name", "engineer_erb"):
            if not signers.get(key):
                problems.append(f"signers.{key}")
        valid = signers.get("architect_valid_until")
        if valid and valid < today.isoformat():
            problems.append("signers.architect_expired")
    if (plan.get("cost_low") or plan.get("cost_high")) and not (plan.get("cost_low") and plan.get("cost_high")):
        problems.append("cost")
    declarations = attrs.get("declarations") or {}
    for key in ("author", "not_copied", "no_third_party", "terms"):
        if declarations.get(key) is not True:
            problems.append(f"declarations.{key}")
    if not has_cover:
        problems.append("cover")
    return problems


def price_from(packages: list[dict]) -> int | None:
    prices = [int(p["price"]) for p in packages if p.get("price")]
    return min(prices) if prices else None


# ---------------------------------------------------------------- plot fit

DEFAULT_SETBACKS = {"front": 3.0, "rear": 1.5, "side": 1.5}
TIGHT_MARGIN_M = 0.5


def plot_fit(
    plot_w,
    plot_d,
    *,
    footprint_w=None,
    footprint_d=None,
    min_plot_w=None,
    min_plot_d=None,
    setbacks: dict | None = None,
) -> dict:
    """Does a plan's footprint sit inside a plot after setbacks?

    Returns verdict "fits", "tight", "no" or "unknown", the buildable box and
    the footprint as placed (rotated when that helps).
    """
    pw = number(plot_w, 1, 10000)
    pd = number(plot_d, 1, 10000)
    if not pw or not pd:
        return {"verdict": "unknown", "reason": "plot"}
    sb = dict(DEFAULT_SETBACKS)
    for key in sb:
        value = number((setbacks or {}).get(key), 0, 100)
        if value is not None:
            sb[key] = value
    build_w = pw - 2 * sb["side"]
    build_d = pd - sb["front"] - sb["rear"]
    fw = number(footprint_w, 1, 10000)
    fd = number(footprint_d, 1, 10000)
    base = {
        "plot": {"w": pw, "d": pd},
        "setbacks": sb,
        "buildable": {"w": round(max(build_w, 0), 2), "d": round(max(build_d, 0), 2)},
    }
    if not fw or not fd:
        mw = number(min_plot_w, 1, 10000)
        md = number(min_plot_d, 1, 10000)
        if not mw or not md:
            return {**base, "verdict": "unknown", "reason": "plan"}
        straight = min(pw - mw, pd - md)
        turned = min(pw - md, pd - mw)
        margin = max(straight, turned)
        verdict = "fits" if margin >= TIGHT_MARGIN_M else "tight" if margin >= 0 else "no"
        return {**base, "verdict": verdict, "basis": "min_plot", "margin": round(margin, 2), "rotated": turned > straight}
    if build_w <= 0 or build_d <= 0:
        return {**base, "verdict": "no", "basis": "footprint", "margin": round(min(build_w, build_d), 2), "rotated": False}
    straight = min(build_w - fw, build_d - fd)
    turned = min(build_w - fd, build_d - fw)
    rotated = turned > straight
    margin = turned if rotated else straight
    verdict = "fits" if margin >= TIGHT_MARGIN_M else "tight" if margin >= 0 else "no"
    placed = {"w": fd, "d": fw} if rotated else {"w": fw, "d": fd}
    return {**base, "verdict": verdict, "basis": "footprint", "margin": round(margin, 2), "rotated": rotated, "footprint": placed}


# ---------------------------------------------------------------- search

GENERIC_WORDS = {
    "ramani", "mchoro", "michoro", "plan", "plans", "design", "designs", "nyumba", "house", "ya", "za",
    "la", "na", "kwa", "the", "a", "of", "vyumba", "vya", "chumba", "bedroom", "bedrooms", "rooms",
}
STYLE_WORDS = {
    "bungalow": "bungalow",
    "maisonette": "maisonette",
    "ghorofa": "storey",
    "storey": "storey",
    "story": "storey",
    "flat": "flat_roof",
    "modern": "modern",
    "kisasa": "modern",
    "gable": "gable",
    "commercial": "commercial",
    "biashara": "commercial",
}


def _fold(value: str) -> str:
    raw = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", raw.lower())).strip()


def parse_query(q: str) -> dict:
    """Turn a free-text query into hints: bedrooms, style, boq, floors and leftover words."""
    words = _fold(q).split()
    hints: dict = {"words": []}
    for i, word in enumerate(words):
        if word.isdigit():
            n = int(word)
            nxt = words[i + 1] if i + 1 < len(words) else ""
            prev = words[i - 1] if i else ""
            if nxt in {"bedroom", "bedrooms", "bed", "beds", "br"} or prev in {"vyumba", "chumba"}:
                hints["bedrooms"] = n
                continue
            if 1 <= n <= 30 and "bedrooms" not in hints:
                hints["bedrooms"] = n
                continue
        if word in STYLE_WORDS:
            style = STYLE_WORDS[word]
            if style == "storey":
                hints["multi_floor"] = True
            else:
                hints["style"] = style
            continue
        if word == "boq":
            hints["boq"] = True
            continue
        if word in GENERIC_WORDS:
            continue
        hints["words"].append(word)
    return hints


def matches_query(plan: dict, q: str) -> bool:
    if not q or not q.strip():
        return True
    hints = parse_query(q)
    if "bedrooms" in hints and int(plan.get("bedrooms") or 0) != hints["bedrooms"]:
        return False
    if hints.get("style") and plan.get("style") != hints["style"]:
        return False
    if hints.get("multi_floor") and int(plan.get("floors") or 1) < 2 and plan.get("style") not in {"storey", "maisonette"}:
        return False
    if hints.get("boq") and not ((plan.get("attributes") or {}).get("included") or {}).get("boq"):
        return False
    if not hints["words"]:
        return True
    hay = _fold(" ".join(str(plan.get(k) or "") for k in ("title", "description", "code", "style", "seller_name")))
    return all(word in hay for word in hints["words"])


# ---------------------------------------------------------------- filters

SORTS = {"newest", "price_asc", "price_desc", "area_asc", "area_desc", "views"}


def _overlaps(low, high, want_low, want_high) -> bool:
    if low is None and high is None:
        return False
    low = low if low is not None else high
    high = high if high is not None else low
    if want_low is not None and high < want_low:
        return False
    if want_high is not None and low > want_high:
        return False
    return True


def matches_filters(plan: dict, f: dict) -> bool:
    attrs = plan.get("attributes") or {}
    if f.get("bedrooms") is not None:
        want = int(f["bedrooms"])
        have = int(plan.get("bedrooms") or 0)
        if (want >= 5 and have < 5) or (want < 5 and have != want):
            return False
    if f.get("floors") is not None:
        want = int(f["floors"])
        have = int(plan.get("floors") or 1)
        if (want >= 3 and have < 3) or (want < 3 and have != want):
            return False
    area = plan.get("built_area_m2")
    if f.get("area_min") is not None and (area is None or area < f["area_min"]):
        return False
    if f.get("area_max") is not None and (area is None or area > f["area_max"]):
        return False
    price = plan.get("price_from")
    if f.get("price_min") is not None and (price is None or price < f["price_min"]):
        return False
    if f.get("price_max") is not None and (price is None or price > f["price_max"]):
        return False
    if f.get("cost_min") is not None or f.get("cost_max") is not None:
        if not _overlaps(plan.get("cost_low"), plan.get("cost_high"), f.get("cost_min"), f.get("cost_max")):
            return False
    if f.get("style") and plan.get("style") not in f["style"]:
        return False
    if f.get("readiness") and plan.get("readiness") not in f["readiness"]:
        return False
    if f.get("boq") and not (attrs.get("included") or {}).get("boq"):
        return False
    if f.get("license"):
        licences = {p.get("license") for p in plan.get("packages") or []}
        if not licences.intersection(f["license"]):
            return False
    if f.get("verified") and not plan.get("seller_verified"):
        return False
    if f.get("region") and f["region"] not in (plan.get("seller_regions") or []):
        return False
    if f.get("plot_w") and f.get("plot_d"):
        result = plot_fit(
            f["plot_w"],
            f["plot_d"],
            footprint_w=plan.get("footprint_w"),
            footprint_d=plan.get("footprint_d"),
            min_plot_w=plan.get("min_plot_w"),
            min_plot_d=plan.get("min_plot_d"),
        )
        if result["verdict"] not in {"fits", "tight"}:
            return False
    return True


def parse_filters(params: dict) -> dict:
    """Read query parameters into a filter dict. Bad values are ignored, not errors."""

    def split(key: str, allowed) -> list[str]:
        raw = params.get(key) or ""
        return [v for v in str(raw).split(",") if v in allowed]

    f: dict = {
        "bedrooms": count(params.get("bedrooms"), 0, 30),
        "floors": count(params.get("floors"), 1, 10),
        "area_min": number(params.get("area_min")),
        "area_max": number(params.get("area_max")),
        "price_min": money(params.get("price_min")),
        "price_max": money(params.get("price_max")),
        "cost_min": money(params.get("cost_min")),
        "cost_max": money(params.get("cost_max")),
        "plot_w": number(params.get("plot_w"), 1, 10000),
        "plot_d": number(params.get("plot_d"), 1, 10000),
        "style": split("style", C.STYLES),
        "readiness": split("readiness", C.READINESS),
        "license": split("license", C.LICENSES),
        "boq": str(params.get("boq") or "") in C.TRUE,
        "verified": str(params.get("verified") or "") in C.TRUE,
        "region": choice(params.get("region"), C.REGIONS),
    }
    return f


def sort_plans(items: list[dict], sort: str) -> list[dict]:
    if sort == "price_asc":
        return sorted(items, key=lambda p: (p.get("price_from") is None, p.get("price_from") or 0))
    if sort == "price_desc":
        return sorted(items, key=lambda p: -(p.get("price_from") or 0))
    if sort == "area_asc":
        return sorted(items, key=lambda p: (p.get("built_area_m2") is None, p.get("built_area_m2") or 0))
    if sort == "area_desc":
        return sorted(items, key=lambda p: -(p.get("built_area_m2") or 0))
    if sort == "views":
        return sorted(items, key=lambda p: -(p.get("views_count") or 0))
    return sorted(items, key=lambda p: str(p.get("published_at") or p.get("created_at") or ""), reverse=True)


# ---------------------------------------------------------------- designers


def clean_profile(raw: dict | None) -> dict:
    src = raw if isinstance(raw, dict) else {}
    seller_type = choice(src.get("seller_type"), C.SELLER_TYPES)
    if not seller_type:
        raise Invalid("seller_type", "Choose what kind of designer you are")
    name = text(src.get("display_name"), 80)
    if len(name) < 2:
        raise Invalid("display_name", "Enter your name or firm")
    price_from_value = money(src.get("price_from"))
    portfolio = []
    for item in (src.get("portfolio") or [])[: C.MAX_PORTFOLIO] if isinstance(src.get("portfolio"), list) else []:
        if not isinstance(item, dict):
            continue
        url = text(item.get("url"), 500)
        if not url.startswith("https://"):
            continue
        portfolio.append(
            {
                "url": url,
                "caption": text(item.get("caption"), 120),
                "region": choice(item.get("region"), C.REGIONS),
                "year": count(item.get("year"), 1950, 2100),
                "built": bool(item.get("built")),
            }
        )
    phone = re.sub(r"[^0-9+]", "", str(src.get("phone") or ""))[:16]
    whatsapp = re.sub(r"[^0-9+]", "", str(src.get("whatsapp") or ""))[:16]
    logo = text(src.get("logo_url"), 500)
    return {
        "seller_type": seller_type,
        "display_name": name,
        "firm_name": text(src.get("firm_name"), 80),
        "bio": text(src.get("bio"), 1200),
        "logo_url": logo if logo.startswith("https://") else "",
        "regions": choices(src.get("regions"), C.REGIONS, 28),
        "services": choices(src.get("services"), C.SERVICES),
        "languages": choices(src.get("languages"), C.LANGUAGES) or ["sw"],
        "price_from": price_from_value,
        "turnaround_days": count(src.get("turnaround_days"), 0, 365),
        "phone": phone,
        "whatsapp": whatsapp,
        "portfolio": portfolio,
    }


def clean_seller(raw: dict | None) -> dict:
    """Who is selling this plan, shown on the plan. Defaults come from the account; all optional."""
    src = raw if isinstance(raw, dict) else {}
    phone = "".join(ch for ch in str(src.get("phone") or "") if ch.isdigit() or ch == "+")[:16]
    whatsapp = "".join(ch for ch in str(src.get("whatsapp") or "") if ch.isdigit() or ch == "+")[:16]
    return {
        "type": choice(src.get("type"), C.SELLER_TYPES),
        "name": text(src.get("name"), 80),
        "phone": phone,
        "whatsapp": whatsapp,
    }


def clean_registration(raw: dict | None) -> dict:
    src = raw if isinstance(raw, dict) else {}
    body = choice(src.get("body"), C.BODIES)
    if not body:
        raise Invalid("body", "Choose the registration body")
    reg = text(src.get("number"), 40)
    if len(reg) < 2:
        raise Invalid("number", "Enter the registration number")
    expiry = iso_date(src.get("expires_on"))
    if not expiry:
        raise Invalid("expires_on", "Enter the expiry date")
    return {
        "body": body,
        "body_other": text(src.get("body_other"), 60) if body == "OTHER" else "",
        "number": reg,
        "holder_name": text(src.get("holder_name"), 120),
        "expires_on": expiry,
    }


def registration_state(row: dict | None, today: date | None = None) -> str:
    if not row:
        return "none"
    status = str(row.get("status") or "none")
    if status == "verified":
        expires = str(row.get("expires_on") or "")
        if expires and expires < (today or date.today()).isoformat():
            return "expired"
    return status if status in C.REG_STATUSES else "none"


def response_badge(minutes: float | None) -> str:
    if minutes is None:
        return ""
    if minutes <= 60:
        return "within_hour"
    if minutes <= 24 * 60:
        return "within_day"
    return ""


# ---------------------------------------------------------------- requests and quotes


def clean_request(raw: dict | None) -> dict:
    src = raw if isinstance(raw, dict) else {}
    region = choice(src.get("region"), C.REGIONS)
    if not region:
        raise Invalid("region", "Choose the region")
    plot_w = number(src.get("plot_w"), 1, 10000)
    plot_d = number(src.get("plot_d"), 1, 10000)
    plot_area = number(src.get("plot_area"), 10, 10000000)
    if not ((plot_w and plot_d) or plot_area):
        raise Invalid("plot", "Enter the plot size")
    bedrooms = count(src.get("bedrooms"), 0, 30)
    if bedrooms is None:
        raise Invalid("bedrooms", "How many bedrooms?")
    low = money(src.get("budget_low"))
    high = money(src.get("budget_high"))
    if low is not None and high is not None and high < low:
        low, high = high, low
    return {
        "region": region,
        "plot_w": plot_w,
        "plot_d": plot_d,
        "plot_area": plot_area or (round(plot_w * plot_d, 2) if plot_w and plot_d else None),
        "bedrooms": bedrooms,
        "floors": count(src.get("floors"), 1, 10) or 1,
        "budget_low": low,
        "budget_high": high,
        "style_notes": text(src.get("style_notes"), 1000),
        "timeline": text(src.get("timeline"), 80),
        "designer_id": text(src.get("designer_id"), 64),
    }


def clean_quote(raw: dict | None) -> dict:
    src = raw if isinstance(raw, dict) else {}
    price = money(src.get("price"))
    if not price:
        raise Invalid("price", "Enter your price")
    days = count(src.get("days"), 1, 365)
    if not days:
        raise Invalid("days", "Enter the timeline in days")
    message = text(src.get("message"), 1000)
    if len(message) < 5:
        raise Invalid("message", "Write a short message")
    return {"price": price, "days": days, "message": message}


# Words a buyer may write in style_notes for each plan style (SW and EN, lower case).
STYLE_WORDS: dict[str, tuple[str, ...]] = {
    "modern": ("modern", "kisasa", "contemporary"),
    "flat_roof": ("flat roof", "flat-roof", "paa bapa", "bapa"),
    "gable": ("gable", "pembe"),
    "maisonette": ("maisonette", "maisonnette"),
    "bungalow": ("bungalow", "bangalow"),
    "storey": ("storey", "story", "ghorofa", "gorofa", "double storey"),
    "commercial": ("commercial", "biashara", "frem", "fremu", "shop"),
}


def request_styles(request: dict) -> set[str]:
    """Plan styles named in a request's style notes."""
    notes = f" {str(request.get('style_notes') or '').lower()} "
    found: set[str] = set()
    for style, words in STYLE_WORDS.items():
        if any(re.search(rf"(?<![a-z]){re.escape(w)}(?![a-z])", notes) for w in words):
            found.add(style)
    return found


def seller_can_quote(seller_id: str, request: dict) -> bool:
    """Any seller with a published plan may see and quote an open request, unless the
    buyer invited one seller only (designer_id), or it is the seller's own request."""
    if str(request.get("buyer_id") or "") == seller_id:
        return False
    invited = str(request.get("designer_id") or "")
    return not invited or invited == seller_id


def seller_matches_request(seller_id: str, plans: list[dict], request: dict) -> bool:
    """Who gets a new-request notification. Uses plan data only: a published plan whose
    style the buyer named. Plans carry no region, so region cannot match from plan data."""
    if not seller_can_quote(seller_id, request):
        return False
    if request.get("designer_id"):
        return True
    wanted = request_styles(request)
    return bool(wanted) and any(p.get("status") == "published" and p.get("style") in wanted for p in plans)


def can_open_attachments(user_id: str, request: dict, quotes: list[dict], *, admin: bool = False) -> bool:
    """Request attachments: the requester, admins, the invited seller and the seller whose
    quote the requester accepted. Other sellers see the brief only."""
    if admin or str(request.get("buyer_id") or "") == user_id:
        return True
    if request.get("designer_id") and str(request.get("designer_id")) == user_id:
        return True
    accepted = str(request.get("accepted_quote_id") or "")
    return any(
        str(q.get("designer_id") or "") == user_id and (q.get("status") == "accepted" or (accepted and str(q.get("id")) == accepted))
        for q in quotes
    )


def designer_matches_request(profile: dict, request: dict) -> bool:
    if request.get("designer_id"):
        return profile.get("user_id") == request["designer_id"]
    regions = profile.get("regions") or []
    services = profile.get("services") or []
    if regions and request.get("region") not in regions:
        return False
    return not services or "custom_plans" in services or "plan_adaptation" in services


# ---------------------------------------------------------------- orders and reviews

CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def short_code(prefix: str, entropy: bytes, length: int = 8) -> str:
    """Human code such as JL-7KQ2M9XA from random bytes (no 0/O/1/I)."""
    n = int.from_bytes(entropy, "big")
    out = ""
    for _ in range(length):
        out += CODE_ALPHABET[n % len(CODE_ALPHABET)]
        n //= len(CODE_ALPHABET)
    return f"{prefix}-{out}"


def initials(name: str) -> str:
    parts = [p for p in re.split(r"\s+", name or "") if p]
    return " ".join(f"{p[0].upper()}." for p in parts[:3])


def clean_review(raw: dict | None) -> dict:
    raw = raw or {}
    out: dict = {}
    for key in C.REVIEW_CATEGORIES:
        score = count(raw.get(key), 1, 5)
        if score is None:
            raise Invalid(key, "Give every category 1 to 5 stars")
        out[key] = score
    out["body"] = text(raw.get("body"), C.MAX_REVIEW_CHARS)
    return out


def rating_summary(rows: list[dict]) -> dict | None:
    """Average of visible reviews: overall and per category, rounded to one decimal."""
    seen = [r for r in rows if r.get("status", "visible") == "visible"]
    if not seen:
        return None
    cats = {k: round(sum(int(r.get(k) or 0) for r in seen) / len(seen), 1) for k in C.REVIEW_CATEGORIES}
    overall = round(sum(cats.values()) / len(cats), 1)
    return {"average": overall, "count": len(seen), **cats}
