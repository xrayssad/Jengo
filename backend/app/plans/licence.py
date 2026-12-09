"""Licence certificates and stamped deliverables for Ramani orders.

The certificate is drawn with Pillow and saved as a one-page PDF. Delivered PDFs get a
cover page (the licence summary) and a small "Licensed to ... / order ..." mark on every
page, using pypdfium2. Other file types are delivered as uploaded.
"""

from __future__ import annotations

import io
import re
import unicodedata
from datetime import datetime

from PIL import Image, ImageDraw, ImageFont

LICENSE_LABEL = {
    "single_build": "Ujenzi mmoja / Single build",
    "unlimited_build": "Ujenzi bila kikomo / Unlimited builds",
    "study_set": "Seti ya kujifunza / Study set",
}
LICENSE_TERMS = {
    "single_build": [
        "Leseni hii inaruhusu kujenga nyumba moja tu, kwenye kiwanja kimoja.",
        "This licence allows one house only, on one plot.",
    ],
    "unlimited_build": [
        "Leseni hii inaruhusu kujenga mara nyingi, si kuuza au kusambaza ramani.",
        "This licence allows many builds, not selling or sharing the plan.",
    ],
    "study_set": [
        "Kwa kusoma na kupanga tu. Hairuhusu ujenzi wala kuwasilisha kwa kibali.",
        "For study and planning only. No building or permit submission.",
    ],
}
COMMON_TERMS = [
    ("Leseni hii ni ya mtu aliyetajwa tu; haihamishwi.", "This licence is personal and non-transferable."),
    ("Huwezi kuuza, kushiriki wala kuchapisha ramani hii.", "No resale, sharing or publishing of this plan."),
    ("Mbunifu anabaki na hakimiliki ya ramani.", "The designer keeps the copyright."),
    ("Ramani hii si kibali cha ujenzi.", "This plan is not a building permit."),
    ("Jengo haishikilii pesa wala haithibitishi malipo.", "Jengo does not hold money or confirm payments."),
]

A4 = (1240, 1754)  # 150 dpi


def ascii_text(value: str, limit: int = 120) -> str:
    """The bundled font covers ASCII only; fold accents and drop the rest."""
    folded = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", folded).strip()[:limit]


def _font(size: int):
    return ImageFont.load_default(size=size)


def _wrap(draw: ImageDraw.ImageDraw, text: str, font, width: int) -> list[str]:
    words, lines, line = text.split(), [], ""
    for word in words:
        trial = f"{line} {word}".strip()
        if draw.textlength(trial, font=font) <= width:
            line = trial
        else:
            if line:
                lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


def certificate_image(info: dict) -> Image.Image:
    """info: licence_no, buyer, seller, plan_title, plan_code, license, issued (datetime), order_code, verify_url."""
    img = Image.new("RGB", A4, "white")
    d = ImageDraw.Draw(img)
    ink, soft = (29, 26, 22), (95, 88, 80)
    x, w = 110, A4[0] - 220
    d.rectangle([60, 60, A4[0] - 60, A4[1] - 60], outline=ink, width=3)
    y = 120
    d.text((A4[0] // 2, y), "JENGO - RAMANI", font=_font(26), fill=soft, anchor="mt")
    y += 60
    d.text((A4[0] // 2, y), "Cheti cha Leseni ya Ramani", font=_font(54), fill=ink, anchor="mt")
    y += 76
    d.text((A4[0] // 2, y), "Plan Licence Certificate", font=_font(32), fill=soft, anchor="mt")
    y += 70
    d.text((A4[0] // 2, y), ascii_text(info.get("licence_no")), font=_font(46), fill=ink, anchor="mt")
    y += 90
    d.line([x, y, x + w, y], fill=ink, width=3)
    y += 40
    issued = info.get("issued")
    rows = [
        ("Mwenye leseni / Licensee", info.get("buyer")),
        ("Mbunifu / Designer", info.get("seller")),
        ("Ramani / Plan", f"{info.get('plan_title')} ({info.get('plan_code')})"),
        ("Leseni / Licence", LICENSE_LABEL.get(str(info.get("license")), str(info.get("license")))),
        ("Tarehe / Date", issued.strftime("%d %b %Y") if isinstance(issued, datetime) else str(issued or "")),
        ("Oda / Order", info.get("order_code")),
    ]
    for label, value in rows:
        d.text((x, y), label, font=_font(24), fill=soft)
        for line in _wrap(d, ascii_text(value, 160), _font(34), w)[:2]:
            y += 34
            d.text((x, y), line, font=_font(34), fill=ink)
        y += 56
    d.line([x, y, x + w, y], fill=(200, 194, 186), width=2)
    y += 34
    for line in LICENSE_TERMS.get(str(info.get("license")), []):
        for part in _wrap(d, line, _font(28), w):
            d.text((x, y), part, font=_font(28), fill=ink)
            y += 38
    y += 16
    for sw, en in COMMON_TERMS:
        for part in _wrap(d, f"- {sw}", _font(25), w):
            d.text((x, y), part, font=_font(25), fill=ink)
            y += 33
        for part in _wrap(d, f"  {en}", _font(23), w):
            d.text((x, y), part, font=_font(23), fill=soft)
            y += 31
        y += 8
    foot = A4[1] - 150
    d.text((x, foot), "Hakiki / Verify:", font=_font(22), fill=soft)
    d.text((x, foot + 30), ascii_text(info.get("verify_url"), 140), font=_font(22), fill=ink)
    d.text((x, foot + 60), f"Masharti / Terms: {ascii_text(info.get('terms_version'))}", font=_font(20), fill=soft)
    return img


def certificate_pdf(info: dict) -> bytes:
    out = io.BytesIO()
    certificate_image(info).save(out, format="PDF", resolution=150)
    return out.getvalue()


def _stamp_jpeg(text: str) -> bytes:
    font = _font(26)
    probe = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    width = int(probe.textlength(text, font=font)) + 24
    img = Image.new("RGB", (width, 40), "white")
    ImageDraw.Draw(img).text((12, 6), text, font=font, fill=(80, 80, 80))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=88)
    return buf.getvalue()


def stamp_pdf(data: bytes, info: dict) -> bytes:
    """A cover page plus a "Licensed to ..." mark on each page. Raises ValueError when the
    PDF cannot be opened, so the caller can deliver the file as uploaded."""
    import pypdfium2 as pdfium

    try:
        source = pdfium.PdfDocument(data)
    except Exception as exc:  # encrypted or broken
        raise ValueError("pdf not readable") from exc
    cover_bytes = certificate_pdf(info)
    doc = pdfium.PdfDocument(cover_bytes)
    doc.import_pages(source)
    text = ascii_text(f"Licensed to {info.get('buyer')} / order {info.get('order_code')} / {info.get('licence_no')}", 140)
    jpeg = _stamp_jpeg(text)
    ratio = 40 / Image.open(io.BytesIO(jpeg)).width
    for index in range(1, len(doc)):
        page = doc[index]
        width, _ = page.get_size()
        mark = pdfium.PdfImage.new(doc)
        mark.load_jpeg(io.BytesIO(jpeg), inline=False)
        mark_w = min(width * 0.7, 420)
        mark.set_matrix(pdfium.PdfMatrix().scale(mark_w, mark_w * ratio).translate(10, 6))
        page.insert_obj(mark)
        page.gen_content()
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()
