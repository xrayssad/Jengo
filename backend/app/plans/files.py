"""Upload checks, watermarking and preview hashing for Ramani files."""

from __future__ import annotations

import io
import math
import os
import re
import zipfile
from dataclasses import dataclass

from app.plans import config as C
from app.plans.rules import Invalid

IMAGE_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
PDF_TYPE = "application/pdf"
DWG_TYPES = {"image/vnd.dwg", "application/acad", "application/x-dwg", "application/dwg", "application/octet-stream"}
DXF_TYPES = {"image/vnd.dxf", "application/dxf", "application/x-dxf", "text/plain", "application/octet-stream"}
ZIP_TYPES = {"application/zip", "application/x-zip-compressed", "application/octet-stream"}

PURPOSES = {
    "image": {".jpg", ".jpeg", ".png", ".webp"},
    "preview": {".jpg", ".jpeg", ".png", ".webp", ".pdf"},
    "document": {".jpg", ".jpeg", ".png", ".pdf"},
    "deliverable": {".pdf", ".dwg", ".dxf", ".zip"},
}
LIMITS = {
    "image": C.MAX_IMAGE_BYTES,
    "preview": C.MAX_PREVIEW_PDF_BYTES,
    "document": C.MAX_REG_DOC_BYTES,
    "deliverable": C.MAX_DELIVERABLE_BYTES,
}
EXECUTABLE_EXT = {
    ".exe", ".dll", ".bat", ".cmd", ".com", ".msi", ".scr", ".ps1", ".sh", ".js", ".jar", ".vbs",
    ".apk", ".app", ".bin", ".elf", ".py", ".php", ".html", ".htm", ".svg", ".lnk", ".iso", ".dmg",
}
EXECUTABLE_MAGIC = (b"MZ", b"\x7fELF", b"\xca\xfe\xba\xbe", b"\xcf\xfa\xed\xfe", b"\xfe\xed\xfa\xce", b"#!")


@dataclass
class Checked:
    name: str
    ext: str
    mime: str
    data: bytes


def safe_name(name: str) -> str:
    base = os.path.basename(str(name or "").replace("\\", "/"))
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._") or "file"
    stem, dot, ext = base.rpartition(".")
    if not dot:
        stem, ext = base, ""
    stem = stem.strip("._-")[:60] or "file"
    return f"{stem}.{ext.lower()[:8]}" if ext else stem


def sniff(data: bytes) -> str:
    head = data[:16]
    if head[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if head[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if head[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if head[:5] == b"%PDF-":
        return PDF_TYPE
    if head[:4] == b"AC10" and head[4:6].isdigit():
        return "image/vnd.dwg"
    if head[:4] == b"PK\x03\x04":
        return "application/zip"
    if any(head.startswith(m) for m in EXECUTABLE_MAGIC):
        return "application/x-executable"
    sample = data[:2048]
    if b"\x00" not in sample:
        try:
            decoded = sample.decode("ascii")
        except UnicodeDecodeError:
            decoded = ""
        if decoded.lstrip().startswith("0") and "SECTION" in decoded:
            return "image/vnd.dxf"
    return ""


EXPECTED = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": PDF_TYPE,
    ".dwg": "image/vnd.dwg",
    ".dxf": "image/vnd.dxf",
    ".zip": "application/zip",
}


def _zip_is_safe(data: bytes) -> bool:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            total = 0
            for info in archive.infolist():
                name = info.filename.lower()
                if name.startswith("/") or ".." in name.split("/"):
                    return False
                if os.path.splitext(name)[1] in EXECUTABLE_EXT or name.endswith(".zip"):
                    return False
                total += info.file_size
                if total > C.MAX_DELIVERABLE_BYTES * 4:
                    return False
                if info.file_size and not info.is_dir():
                    with archive.open(info) as handle:
                        head = handle.read(4)
                    if any(head.startswith(m) for m in EXECUTABLE_MAGIC):
                        return False
    except (zipfile.BadZipFile, RuntimeError, NotImplementedError):
        return False
    return True


def scan_for_viruses(data: bytes, name: str) -> bool:
    """Hook for a real scanner. Return False to reject. The default allows the file."""
    return True


_scanner = scan_for_viruses


def set_scanner(fn) -> None:
    global _scanner
    _scanner = fn


def check_upload(name: str, declared_mime: str, data: bytes, purpose: str) -> Checked:
    if purpose not in PURPOSES:
        raise Invalid("file", "Unknown upload")
    if not data:
        raise Invalid("file", "The file is empty")
    if len(data) > LIMITS[purpose]:
        raise Invalid("file", f"The file is too large. The limit is {LIMITS[purpose] // C.MB} MB")
    clean = safe_name(name)
    ext = os.path.splitext(clean)[1].lower()
    if ext in EXECUTABLE_EXT or ext not in PURPOSES[purpose]:
        raise Invalid("file", "This file type is not allowed")
    real = sniff(data)
    if real == "application/x-executable":
        raise Invalid("file", "This file type is not allowed")
    if real != EXPECTED[ext]:
        raise Invalid("file", "The file content does not match its type")
    declared = (declared_mime or "").split(";")[0].strip().lower()
    allowed_declared = {
        ".jpg": set(IMAGE_TYPES) | {"image/jpg"},
        ".jpeg": set(IMAGE_TYPES) | {"image/jpg"},
        ".png": set(IMAGE_TYPES),
        ".webp": set(IMAGE_TYPES),
        ".pdf": {PDF_TYPE, "application/octet-stream"},
        ".dwg": DWG_TYPES,
        ".dxf": DXF_TYPES,
        ".zip": ZIP_TYPES,
    }[ext]
    if declared and declared not in allowed_declared:
        raise Invalid("file", "The file type does not match")
    if ext == ".zip" and not _zip_is_safe(data):
        raise Invalid("file", "The archive contains files that are not allowed")
    if not _scanner(data, clean):
        raise Invalid("file", "The file did not pass the safety scan")
    return Checked(name=clean, ext=ext, mime=EXPECTED[ext], data=data)


# ---------------------------------------------------------------- images


def _pil():
    try:
        from PIL import Image, ImageDraw, ImageFont, ImageOps
    except ImportError as exc:  # pragma: no cover - deploy installs Pillow
        raise Invalid("file", "Image processing is not available") from exc
    return Image, ImageDraw, ImageFont, ImageOps


def _font(size: int):
    _, _, ImageFont, _ = _pil()
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
    ):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # pragma: no cover
        return ImageFont.load_default()


def _pages(checked: Checked) -> list:
    Image, _, _, ImageOps = _pil()
    if checked.ext == ".pdf":
        try:
            import pypdfium2 as pdfium
        except ImportError as exc:  # pragma: no cover
            raise Invalid("file", "PDF previews are not available. Upload images of the sheets") from exc
        try:
            doc = pdfium.PdfDocument(checked.data)
        except Exception as exc:
            raise Invalid("file", "Could not read the PDF") from exc
        out = []
        for index in range(min(len(doc), C.PREVIEW_MAX_PAGES)):
            page = doc[index]
            width = page.get_width() or 1
            scale = min(2.0, C.PREVIEW_MAX_SIDE / max(width, page.get_height() or 1))
            out.append(page.render(scale=scale).to_pil().convert("RGB"))
        doc.close()
        return out
    try:
        image = Image.open(io.BytesIO(checked.data))
        image = ImageOps.exif_transpose(image)
        return [image.convert("RGB")]
    except Exception as exc:
        raise Invalid("file", "Could not read the image") from exc


def watermark(image, code: str):
    """Diagonal repeated "JENGO PREVIEW <code>" over a low-resolution copy."""
    Image, ImageDraw, _, _ = _pil()
    image = image.copy()
    image.thumbnail((C.PREVIEW_MAX_SIDE, C.PREVIEW_MAX_SIDE))
    w, h = image.size
    label = f"{C.WATERMARK_TEXT}  {code}".strip()
    size = max(14, int(min(w, h) / 18))
    font = _font(size)
    diag = int(math.hypot(w, h)) + size * 4
    layer = Image.new("RGBA", (diag, diag), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    step_y = size * 4
    box = draw.textbbox((0, 0), label, font=font)
    step_x = (box[2] - box[0]) + size * 3
    row = 0
    for y in range(0, diag, step_y):
        offset = (row % 2) * (step_x // 2)
        for x in range(-step_x, diag, step_x):
            draw.text((x + offset, y), label, font=font, fill=(20, 20, 20, 70))
            draw.text((x + offset + 1, y + 1), label, font=font, fill=(255, 255, 255, 60))
        row += 1
    layer = layer.rotate(30, resample=Image.BICUBIC)
    left = (diag - w) // 2
    top = (diag - h) // 2
    layer = layer.crop((left, top, left + w, top + h))
    base = image.convert("RGBA")
    base.alpha_composite(layer)
    return base.convert("RGB")


def to_jpeg(image, quality: int = 72) -> bytes:
    out = io.BytesIO()
    image.save(out, format="JPEG", quality=quality, optimize=True, progressive=True)
    return out.getvalue()


def preview_images(checked: Checked, code: str) -> list[bytes]:
    """Watermarked low-resolution JPEGs. The original never leaves the server."""
    return [to_jpeg(watermark(page, code)) for page in _pages(checked)]


def public_image(checked: Checked, max_side: int = 1800) -> bytes:
    """Re-encode a render or photo: strips metadata and anything hidden after the image data."""
    page = _pages(checked)[0]
    page.thumbnail((max_side, max_side))
    return to_jpeg(page, 80)


def average_hash(jpeg: bytes, size: int = 8) -> str:
    """Perceptual hash for DUPLICATE_PREVIEW_CHECK. 64 bits as 16 hex chars."""
    Image, _, _, _ = _pil()
    image = Image.open(io.BytesIO(jpeg)).convert("L").resize((size, size))
    pixels = list(image.tobytes())
    mean = sum(pixels) / len(pixels)
    bits = "".join("1" if p >= mean else "0" for p in pixels)
    return f"{int(bits, 2):0{size * size // 4}x}"


def hash_distance(a: str, b: str) -> int:
    try:
        return bin(int(a, 16) ^ int(b, 16)).count("1")
    except (TypeError, ValueError):
        return 64
