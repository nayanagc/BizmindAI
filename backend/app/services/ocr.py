from __future__ import annotations

import io
import re
from typing import Any

import fitz
import pytesseract
from PIL import Image


def _extract_fields(text: str) -> dict[str, Any]:
    compact = "\n".join(line.strip() for line in text.splitlines() if line.strip())
    patterns = {
        "invoiceNumber": r"\b(?:invoice|bill)\s+(?:no\.?|number|#|id)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-/]{2,})\b",
        "gstNumber": r"\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]Z[A-Z0-9])\b",
        "invoiceDate": r"(?:invoice\s*date|date)\s*[:#-]?\s*(\d{1,2}[/.\-][A-Za-z0-9]{1,3}[/.\-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})",
    }
    fields: dict[str, Any] = {}
    for key, pattern in patterns.items():
        match = re.search(pattern, compact, re.I)
        fields[key] = match.group(1).strip() if match else None
    total_match = re.search(r"\b(?:grand\s*total|total\s*amount|amount\s*payable|net\s*payable|total)\b\s*[:₹\s-]*([₹]?[\d,]+(?:\.\d{1,2})?)", compact, re.I)
    subtotal_match = re.search(r"(?:sub\s*total|taxable\s*value)\s*[:₹\s-]*([₹]?[\d,]+(?:\.\d{1,2})?)", compact, re.I)
    tax_match = re.search(r"(?:gst|tax\s*amount|total\s*tax)\s*[:₹\s-]*([₹]?[\d,]+(?:\.\d{1,2})?)", compact, re.I)
    for key, match in (("totalAmount", total_match), ("subtotal", subtotal_match), ("taxAmount", tax_match)):
        if match:
            try:
                fields[key] = float(re.sub(r"[^0-9.]", "", match.group(1)))
            except ValueError:
                fields[key] = None
        else:
            fields[key] = None
    # Prefer explicit vendor/supplier labels. Otherwise provide a conservative first-line
    # candidate only when it is not a common document heading; all OCR fields require review.
    vendor_match = re.search(r"(?:vendor|supplier|seller)\s*(?:name)?\s*[:#-]\s*([^\n]{2,120})", compact, re.I)
    if vendor_match:
        fields["vendorCandidate"] = vendor_match.group(1).strip()[:120]
    else:
        lines = [line.strip() for line in compact.splitlines() if len(line.strip()) > 2]
        heading_words = {"tax invoice", "invoice", "bill", "receipt", "cash memo"}
        candidate = next((line for line in lines if line.lower().strip(" :") not in heading_words and not re.match(r"^(invoice|bill)\s+(no|number|date)\b", line, re.I)), None)
        fields["vendorCandidate"] = candidate[:120] if candidate else None
    return fields


def extract_document(file_bytes: bytes, filename: str) -> dict[str, Any]:
    name = filename.lower()
    if name.endswith(".pdf"):
        pdf = fitz.open(stream=file_bytes, filetype="pdf")
        images = [Image.open(io.BytesIO(page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False).tobytes("png"))) for page in pdf[:10]]
    elif name.endswith((".png", ".jpg", ".jpeg")):
        images = [Image.open(io.BytesIO(file_bytes))]
    else:
        raise ValueError("Only PDF, PNG and JPG/JPEG files are accepted for OCR.")
    page_results = []
    text_parts = []
    confidences = []
    for page_number, image in enumerate(images, start=1):
        image = image.convert("RGB")
        text = pytesseract.image_to_string(image, config="--psm 6")
        data = pytesseract.image_to_data(image, output_type=pytesseract.Output.DICT, config="--psm 6")
        page_conf = [float(value) for value in data.get("conf", []) if str(value).strip() not in ("", "-1") and float(value) >= 0]
        confidences.extend(page_conf)
        text_parts.append(text)
        page_results.append({"page": page_number, "text": text})
    full_text = "\n".join(text_parts)
    confidence = round(sum(confidences) / len(confidences), 2) if confidences else 0.0
    fields = _extract_fields(full_text)
    return {
        "status": "completed",
        "engine": "Tesseract OCR",
        "text": full_text,
        "pages": page_results,
        "fields": fields,
        "confidence": confidence,
        "reviewRequired": True,
        "reviewMessage": "OCR extraction is a draft. Verify every extracted field against the original invoice before using it for payment or fraud decisions.",
    }
