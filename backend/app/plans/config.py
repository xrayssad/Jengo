"""Constants for Ramani (house plans and designer profiles)."""

import os

TRUE = {"1", "true", "yes", "on"}


def flag(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in TRUE


def plans_enabled() -> bool:
    return flag("PLANS_ENABLED")


def purchase_enabled() -> bool:
    return plans_enabled() and flag("PLANS_PURCHASE_ENABLED")


def duplicate_check_enabled() -> bool:
    return flag("DUPLICATE_PREVIEW_CHECK")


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

SELLER_TYPES = {"architect", "design_firm", "draftsman", "structural_engineer", "quantity_surveyor"}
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
