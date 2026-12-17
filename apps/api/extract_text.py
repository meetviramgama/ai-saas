import sys
import json
import io
from pathlib import Path

def extract(file_path: str) -> dict:
    p = Path(file_path)
    if not p.exists():
        return {"error": f"File not found: {file_path}", "text": ""}

    ext = p.suffix.lower()
    raw = p.read_bytes()
    text = ""

    try:
        if ext == ".pdf":
            text = _extract_pdf_text(raw)
            if not text.strip():
                text = _ocr_pdf(raw)
        elif ext in (".docx", ".doc"):
            from docx import Document
            doc = Document(io.BytesIO(raw))
            text = "\n".join(para.text for para in doc.paragraphs if para.text.strip())
        else:
            text = raw.decode("utf-8", errors="replace")
    except Exception as e:
        return {"error": str(e), "text": ""}

    if not text.strip():
        return {"error": "No readable text found in file (this may be a scanned/image PDF).", "text": ""}
    return {"text": text, "length": len(text), "filename": p.name}


def _extract_pdf_text(raw: bytes) -> str:
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(raw))
    pieces = []
    for page in reader.pages:
        t = ""
        # Try layout-aware extraction first (better for complex layouts)
        try:
            t = page.extract_text(extraction_mode="layout") or ""
        except TypeError:
            t = page.extract_text() or ""
        if not t.strip():
            t = page.extract_text() or ""
        if t.strip():
            pieces.append(t)
    return "\n\n".join(pieces)


def _ocr_pdf(raw: bytes) -> str:
    """Fallback OCR for scanned/image-only PDFs using tesseract."""
    try:
        from pdf2image import convert_from_bytes
        import pytesseract
    except Exception:
        return ""

    try:
        images = convert_from_bytes(raw, dpi=200)
    except Exception:
        return ""

    pieces = []
    for img in images:
        try:
            t = pytesseract.image_to_string(img)
        except Exception:
            t = ""
        if t.strip():
            pieces.append(t)
    return "\n\n".join(pieces)


if __name__ == "__main__":
    result = extract(sys.argv[1])
    print(json.dumps(result, ensure_ascii=False))