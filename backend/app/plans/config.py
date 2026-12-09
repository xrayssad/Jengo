"""Constants for Ramani (house plans and designer profiles)."""

import os

TRUE = {"1", "true", "yes", "on"}


def flag(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in TRUE


def plans_enabled() -> bool:
    """On by default. Set PLANS_ENABLED=false to switch Ramani off (every route answers 404)."""
    return flag("PLANS_ENABLED", True)


def payments_enabled() -> bool:
    """In-app payments. Off: orders are paid outside Jengo and confirmed by the seller."""
    return plans_enabled() and flag("PLANS_PAYMENTS_ENABLED")


def duplicate_check_enabled() -> bool:
    return flag("DUPLICATE_PREVIEW_CHECK", True)


SCANNER_MODES = {"required", "optional", "disabled"}


def scanner_mode() -> str:
    """required: unscanned files stay in quarantine. optional: scan when a scanner exists.
    disabled: no scan (local development only). Defaults to required unless DEBUG is on."""
    raw = (os.environ.get("SCANNER_MODE") or "").strip().lower()
    if raw in SCANNER_MODES:
        return raw
    return "optional" if flag("DEBUG") else "required"


STATUSES = {"draft", "published", "paused", "removed"}
OWNER_STATUSES = {"draft", "published", "paused"}

STYLES = {"modern", "flat_roof", "gable", "maisonette", "bungalow", "storey", "commercial", "other"}
ROOF_TYPES = {"gable", "hip", "flat", "mono_pitch", "concealed", "other"}
FOUNDATION_TYPES = {"strip", "raft", "pad", "pile", "other"}
STRUCTURE_TYPES = {"load_bearing", "rc_frame", "steel", "timber", "other"}
FINISH_LEVELS = {"basic", "standard", "premium"}

READINESS = ("concept", "developed_design", "permit_set_signed", "construction_set")
SIGNED_READINESS = {"permit_set_signed", "construction_set"}

INCLUDED = (
    "floor_plans",
    "elevations",
    "sections",
    "foundation_plan",
    "roof_plan",
    "structural",
    "electrical",
    "plumbing",
    "schedules",
    "boq",
    "renders_3d",
    "specifications",
)
FORMATS = {"pdf", "dwg", "dxf", "model_3d", "images"}
SHEET_SIZES = {"A0", "A1", "A2", "A3", "A4"}
LICENSES = {"single_build", "unlimited_build", "study_set"}

SELLER_TYPES = {"architect", "design_firm", "draftsman", "structural_engineer", "quantity_surveyor", "owner"}

# What a seller needs before listing a plan at each readiness level. Conservative pending legal review
# (frontend/docs/ramani-legal-review.md); mirrored in frontend/src/lib/plans/wizard.ts.
#   none:     anyone signed in
#   declared: a registration entered by the seller (pending or verified; not rejected or expired)
#   verified: a registration an admin has verified
PLAN_READINESS_RULES = {
    "concept": "none",
    "developed_design": "declared",
    "permit_set_signed": "verified",
    "construction_set": "verified",
}
REGISTRATION_LEVELS = ("none", "declared", "verified")
SERVICES = {"custom_plans", "plan_adaptation", "permit_processing", "boq", "supervision", "visualization_3d"}
BODIES = {"AQRB", "ERB", "OTHER"}
REG_STATUSES = {"none", "pending", "verified", "rejected", "expired"}
LANGUAGES = {"sw", "en"}

REGIONS = {
    "Arusha", "Dar es Salaam", "Dodoma", "Geita", "Iringa", "Kagera", "Katavi", "Kigoma",
    "Kilimanjaro", "Lindi", "Manyara", "Mara", "Mbeya", "Morogoro", "Mtwara", "Mwanza",
    "Njombe", "Pwani", "Rukwa", "Ruvuma", "Shinyanga", "Simiyu", "Singida", "Songwe",
    "Tabora", "Tanga", "Unguja", "Pemba",
}

REPORT_REASONS = {"copyright", "copied_design", "misleading_registration", "scam", "harassment", "spam", "other"}
MAX_MESSAGE_CHARS = 2000
REQUEST_STATUSES = {"open", "closed", "awarded"}
QUOTE_STATUSES = {"sent", "accepted", "declined", "withdrawn"}

MEDIA_KINDS = {"cover", "gallery", "preview", "built"}
MAX_GALLERY = 20
MAX_PACKAGES = 6
MAX_PORTFOLIO = 24

MB = 1024 * 1024
MAX_IMAGE_BYTES = 25 * MB
MAX_PREVIEW_PDF_BYTES = 25 * MB
MAX_DELIVERABLE_BYTES = 100 * MB
MAX_REG_DOC_BYTES = 10 * MB
PREVIEW_MAX_SIDE = 1400
PREVIEW_MAX_PAGES = 6
WATERMARK_TEXT = "JENGO PREVIEW"

SIGNED_URL_SECONDS = 300
DOWNLOAD_LIMIT = 5

UPLOADS_PER_HOUR = 60
REQUESTS_PER_DAY = 10
QUOTES_PER_HOUR = 30
REPORTS_PER_HOUR = 10
INQUIRIES_PER_HOUR = 20

# Shared rate limits: action -> (per user, per IP, window seconds). Stored in the database
# (plan_throttle) so every API process sees the same counts.
HOUR = 3600
DAY = 24 * HOUR
RATE_LIMITS: dict[str, tuple[int, int, int]] = {
    # Per-IP limits are several times the per-user ones: mobile networks put many
    # people behind one address (carrier NAT), so the IP limit only stops floods.
    "upload": (UPLOADS_PER_HOUR, 300, HOUR),
    "plan_create": (20, 100, HOUR),
    "request": (REQUESTS_PER_DAY, 60, DAY),
    "attachment": (30, 200, HOUR),
    "quote": (QUOTES_PER_HOUR, 200, HOUR),
    "inquiry": (INQUIRIES_PER_HOUR, 200, HOUR),
    "chat": (60, 600, HOUR),
    "block": (30, 200, HOUR),
    "report": (REPORTS_PER_HOUR, 60, HOUR),
    "takedown": (5, 10, DAY),
    "registration": (5, 30, DAY),
    "view": (120, 1200, HOUR),
    "save": (60, 400, HOUR),
    "file_link": (40, 300, HOUR),
    "order": (10, 60, HOUR),
    "order_action": (60, 400, HOUR),
    "dispute": (5, 30, DAY),
    "review": (10, 60, DAY),
    "licence_check": (60, 300, HOUR),
}

VIEW_WINDOW_MINUTES = 30

# Request attachments (plot sketches, photos, PDFs). Private bucket only.
MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
MAX_ATTACHMENTS = 3

# Archive and PDF limits for the strict content checks.
ZIP_MAX_ENTRIES = 500
ZIP_MAX_DEPTH = 8
ZIP_MAX_RATIO = 100
ZIP_MAX_TOTAL = 4 * 100 * 1024 * 1024
PDF_MAX_STREAMS = 400
MAX_IMAGE_PIXELS = 60_000_000

SCAN_STATUSES = {"pending", "clean", "rejected"}

PUBLIC_BUCKET = "plan-previews"
PRIVATE_BUCKET = "plan-files"


# ---------------------------------------------------------------- orders (payment outside Jengo)

ORDER_STATUSES = {
    "requested",  # buyer picked a package; the seller has not answered
    "awaiting_payment",  # seller accepted; the buyer pays the seller outside Jengo
    "granted",  # seller confirmed payment; licence issued, files open
    "completed",  # buyer confirmed they received the files
    "declined",
    "cancelled",
    "expired",
    "disputed",
    "refunded",  # seller says they refunded outside the app; access revoked
    "revoked",  # admin revoked access
}
ORDER_OPEN = {"requested", "awaiting_payment"}
ORDER_ACCESS = {"granted", "completed"}
ORDER_ACTIVE = ORDER_OPEN | ORDER_ACCESS | {"disputed"}
ORDER_REQUEST_DAYS = 14
DOWNLOADS_PER_FILE_PER_DAY = 10
MAX_ORDER_NOTE = 600
LICENCE_TERMS_VERSION = "2026-12-v1"

REVIEW_CATEGORIES = ("accuracy", "quality", "communication", "speed")
MAX_REVIEW_CHARS = 1500
REQUEST_OPEN_DAYS = 30
# Most sellers told about one new custom request (spam limit).
REQUEST_NOTIFY_MAX = 200
MAX_COMPARE = 3

# Package formats -> file extensions that belong to them. Archives go with every package.
FORMAT_EXTS = {
    "pdf": {".pdf"},
    "dwg": {".dwg"},
    "dxf": {".dxf"},
    "images": {".jpg", ".jpeg", ".png", ".webp"},
    "model_3d": {".skp", ".rvt", ".ifc", ".obj", ".fbx", ".3ds", ".dae", ".glb", ".gltf"},
}
ALWAYS_DELIVER = {".zip"}
