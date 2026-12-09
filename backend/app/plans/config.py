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

REPORT_REASONS = {"copyright", "copied_design", "misleading_registration", "scam", "other"}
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

PUBLIC_BUCKET = "plan-previews"
PRIVATE_BUCKET = "plan-files"
