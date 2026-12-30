#!/usr/bin/env python3
"""
INFO ENT — Real Document Processing Pipeline.
Supports: PDF (PyMuPDF), DOCX, PPTX, TXT, Images (JPG/PNG with optional pytesseract OCR).
Outputs structured JSON to stdout or --output file.
Never invents content: unreadable/scanned pages are flagged with needs_ocr = True.
"""
import argparse
import json
import os
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Dict, List

sys.stdout.reconfigure(encoding="utf-8")

ENT_SPEC_SECTIONS = [
    ("hardware", "Устройства компьютера. Аппаратное и программное обеспечение", [
        "устройства компьютера", "процессор", "память", "программное обеспечение", "арифметико-логическое", "регистр", "озу", "пзу", "software", "hardware"
    ]),
    ("information-logic", "Представление, измерение и кодирование информации. Логика", [
        "единицы измерения", "объем информации", "объём информации", "системы счисления", "двоичн", "ascii", "unicode", "дизъюнкция", "конъюнкция", "инверсия", "таблица истинности", "логические элементы", "логические схемы"
    ]),
    ("networks", "Компьютерные сети и организация сетей", [
        "компьютерные сети", "пропускная способность", "облачные технологии", "сетевые компоненты", "ip-адрес", "dns", "доменных имен", "протокол", "маршрутизатор"
    ]),
    ("spreadsheets", "Электронные таблицы и информационные объекты", [
        "электронная таблица", "excel", "форматирование", "абсолютных и относительных ссылок", "встроенных функций", "условное форматирование", "диаграмм"
    ]),
    ("python-algorithms", "Программирование на Python. Алгоритмы и программы", [
        "python", "трассировка", "алгоритм", "разветвляющ", "цикл while", "цикл for", "массив", "сортировка", "процедура", "функция", "рекурсия", "граф"
    ]),
    ("web-design", "Web-проектирование (HTML, CSS, JS)", [
        "html", "css", "web-страниц", "веб-страниц", "тег", "мультимедиа", "скрипт", "javascript"
    ]),
    ("databases", "Базы данных и SQL", [
        "база данных", "реляционная", "первичный ключ", "sql", "select", "многотабличной", "формы", "отчеты"
    ]),
    ("security", "Информационная безопасность", [
        "информационная безопасность", "идентификации личности", "электронная цифровая подпись", "эцп", "сертификат", "фишинг", "безопасности пользователя"
    ]),
    ("modern-it", "Современные процессы в ИТ (AI, Blockchain, IoT, VR/AR)", [
        "машинного обучения", "нейронные сети", "blockchain", "блокчейн", "интернет вещей", "iot", "виртуальная и дополненная реальность", "vr", "ar"
    ]),
    ("it-startup", "IT Startup и продвижение продуктов", [
        "startup", "стартап", "краудфандинг", "продвижения и продажи"
    ]),
]

FORMULA_PATTERNS = [
    re.compile(r"\b[A-Za-zА-Яа-я]\s*=\s*[A-Za-zА-Яа-я0-9\^\*\(\)\+\-/²³]+\b"),
    re.compile(r"2\s*\^\s*[A-Za-z0-9]+"),
    re.compile(r"log2|log₂|I\s*=\s*K\s*[·\*×]\s*i|N\s*=\s*2\^?i|V\s*=\s*t\s*[·\*×]|SELECT\s+.+\s+FROM", re.IGNORECASE),
]

TERM_PATTERN = re.compile(r"([А-ЯЁ][а-яёA-Za-z0-9\-\s]{2,45})\s*[—–\-]\s*([^.\n]{20,220}\.)")

HEADING_PATTERN = re.compile(
    r"^(?:РАЗДЕЛ|ГЛАВА|ТЕМА|§\s*\d+|\d+\.\d*\.?\s+)?([А-ЯЁA-Z][А-ЯЁA-Z0-9\s,\-\(\):\.]{4,95})$"
)


def detect_headings(text: str) -> List[str]:
    headings: List[str] = []
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if len(line) < 5 or len(line) > 100:
            continue
        if line.endswith(".") and not re.match(r"^\d+\.", line):
            continue
        if re.match(r"^(РАЗДЕЛ|ГЛАВА|ТЕМА|СОДЕРЖАНИЕ|ПРАКТИКУМ|ТЕСТ)", line):
            headings.append(line)
        elif HEADING_PATTERN.match(line) and sum(1 for c in line if c.isupper()) >= len(line.replace(" ", "")) * 0.7:
            headings.append(line)
    # Deduplicate while preserving order
    seen = set()
    result = []
    for h in headings:
        key = h.lower()
        if key not in seen:
            seen.add(key)
            result.append(h)
    return result[:12]


def detect_formulas(text: str) -> List[str]:
    found: List[str] = []
    for pat in FORMULA_PATTERNS:
        for m in pat.findall(text):
            s = m.strip()
            if 3 <= len(s) <= 80 and s not in found:
                found.append(s)
    return found[:10]


def detect_terms(text: str, page_number: int) -> List[Dict[str, Any]]:
    terms: List[Dict[str, Any]] = []
    for match in TERM_PATTERN.finditer(text):
        term = match.group(1).strip()
        definition = match.group(2).strip()
        if len(term.split()) > 5:
            continue
        if any(bad in term.lower() for bad in ["рис", "табл", "стр", "пример", "задание"]):
            continue
        terms.append({
            "term": term,
            "definition": definition,
            "page": page_number,
        })
    return terms[:5]


def detect_table_like(text: str) -> bool:
    lines = [l for l in text.splitlines() if l.strip()]
    tab_lines = sum(1 for l in lines if "\t" in l or "  " in l and len(l.split()) >= 3)
    return tab_lines >= 4


def chunk_page_text(text: str, max_chars: int = 1200) -> List[str]:
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]
    if not paragraphs:
        return []
    chunks: List[str] = []
    current = ""
    for p in paragraphs:
        if len(current) + len(p) + 2 <= max_chars:
            current = f"{current}\n\n{p}".strip() if current else p
        else:
            if current:
                chunks.append(current)
            if len(p) > max_chars:
                for i in range(0, len(p), max_chars):
                    chunks.append(p[i:i + max_chars].strip())
                current = ""
            else:
                current = p
    if current:
        chunks.append(current)
    return chunks


def extract_pdf(file_path: Path) -> Dict[str, Any]:
    import pymupdf

    doc = pymupdf.open(str(file_path))
    pages = []
    metadata = doc.metadata or {}
    for idx in range(len(doc)):
        page = doc[idx]
        text = page.get_text("text") or ""
        text_clean = text.strip()
        images = page.get_images(full=False)
        has_images = len(images) > 0
        needs_ocr = len(text_clean) < 35 and has_images
        headings = detect_headings(text_clean)
        formulas = detect_formulas(text_clean)
        has_tables = detect_table_like(text_clean)
        pages.append({
            "page_number": idx + 1,
            "raw_text": text_clean,
            "char_count": len(text_clean),
            "has_images": has_images,
            "has_tables": has_tables,
            "has_formulas": len(formulas) > 0,
            "formulas": formulas,
            "needs_ocr": needs_ocr,
            "detected_headings": headings,
            "terms": detect_terms(text_clean, idx + 1),
            "chunks": chunk_page_text(text_clean),
        })
    doc.close()
    return {"metadata": metadata, "pages": pages}


def extract_docx(file_path: Path) -> Dict[str, Any]:
    paragraphs: List[str] = []
    with zipfile.ZipFile(file_path, "r") as zf:
        if "word/document.xml" in zf.namelist():
            xml_bytes = zf.read("word/document.xml")
            root = ET.fromstring(xml_bytes)
            ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
            for p in root.findall(".//w:p", ns):
                texts = [t.text for t in p.findall(".//w:t", ns) if t.text]
                line = "".join(texts).strip()
                if line:
                    paragraphs.append(line)
    full_text = "\n\n".join(paragraphs)
    # Paginate roughly every ~3000 chars for traceability
    page_blocks = chunk_page_text(full_text, 3000) or [""]
    pages = []
    for idx, block in enumerate(page_blocks):
        formulas = detect_formulas(block)
        pages.append({
            "page_number": idx + 1,
            "raw_text": block,
            "char_count": len(block),
            "has_images": False,
            "has_tables": detect_table_like(block),
            "has_formulas": len(formulas) > 0,
            "formulas": formulas,
            "needs_ocr": False,
            "detected_headings": detect_headings(block),
            "terms": detect_terms(block, idx + 1),
            "chunks": chunk_page_text(block),
        })
    return {"metadata": {"format": "DOCX"}, "pages": pages}


def extract_pptx(file_path: Path) -> Dict[str, Any]:
    pages = []
    with zipfile.ZipFile(file_path, "r") as zf:
        slides = sorted(
            [n for n in zf.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", n)],
            key=lambda s: int(re.findall(r"\d+", s)[0]),
        )
        ns = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main"}
        for idx, slide_name in enumerate(slides):
            root = ET.fromstring(zf.read(slide_name))
            texts = [t.text.strip() for t in root.findall(".//a:t", ns) if t.text and t.text.strip()]
            block = "\n".join(texts)
            formulas = detect_formulas(block)
            pages.append({
                "page_number": idx + 1,
                "raw_text": block,
                "char_count": len(block),
                "has_images": False,
                "has_tables": detect_table_like(block),
                "has_formulas": len(formulas) > 0,
                "formulas": formulas,
                "needs_ocr": len(block) < 15,
                "detected_headings": detect_headings(block),
                "terms": detect_terms(block, idx + 1),
                "chunks": chunk_page_text(block),
            })
    return {"metadata": {"format": "PPTX", "slides": len(pages)}, "pages": pages}


def extract_txt(file_path: Path) -> Dict[str, Any]:
    raw = file_path.read_bytes()
    text = ""
    for enc in ("utf-8", "cp1251", "latin-1"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    page_blocks = chunk_page_text(text, 3000) or [""]
    pages = []
    for idx, block in enumerate(page_blocks):
        formulas = detect_formulas(block)
        pages.append({
            "page_number": idx + 1,
            "raw_text": block,
            "char_count": len(block),
            "has_images": False,
            "has_tables": detect_table_like(block),
            "has_formulas": len(formulas) > 0,
            "formulas": formulas,
            "needs_ocr": False,
            "detected_headings": detect_headings(block),
            "terms": detect_terms(block, idx + 1),
            "chunks": chunk_page_text(block),
        })
    return {"metadata": {"format": "TXT"}, "pages": pages}


def extract_image(file_path: Path) -> Dict[str, Any]:
    text = ""
    ocr_engine = "none"
    needs_ocr = True
    try:
        import pytesseract
        from PIL import Image

        img = Image.open(file_path)
        text = pytesseract.image_to_string(img, lang="rus+eng").strip()
        ocr_engine = "pytesseract"
        needs_ocr = len(text) < 20
    except Exception:
        ocr_engine = "unavailable"
        needs_ocr = True

    formulas = detect_formulas(text)
    return {
        "metadata": {"format": "IMAGE", "ocr_engine": ocr_engine},
        "pages": [{
            "page_number": 1,
            "raw_text": text,
            "char_count": len(text),
            "has_images": True,
            "has_tables": detect_table_like(text),
            "has_formulas": len(formulas) > 0,
            "formulas": formulas,
            "needs_ocr": needs_ocr,
            "detected_headings": detect_headings(text),
            "terms": detect_terms(text, 1),
            "chunks": chunk_page_text(text),
        }],
    }


def build_analysis_report(pages: List[Dict[str, Any]]) -> Dict[str, Any]:
    total_chars = sum(p["char_count"] for p in pages)
    ocr_pages = [p["page_number"] for p in pages if p["needs_ocr"]]
    image_pages = sum(1 for p in pages if p["has_images"])
    table_pages = sum(1 for p in pages if p["has_tables"])
    formula_pages = sum(1 for p in pages if p["has_formulas"])

    all_headings: List[Dict[str, Any]] = []
    seen_headings: Dict[str, List[int]] = {}
    all_terms: List[Dict[str, Any]] = []
    all_formulas: List[str] = []

    full_text_lower = "\n".join(p["raw_text"].lower() for p in pages)

    for p in pages:
        for h in p["detected_headings"]:
            norm = h.lower().strip()
            if norm not in seen_headings:
                seen_headings[norm] = [p["page_number"]]
                all_headings.append({"heading": h, "page": p["page_number"]})
            else:
                seen_headings[norm].append(p["page_number"])
        for t in p["terms"]:
            all_terms.append(t)
        for f in p["formulas"]:
            if f not in all_formulas:
                all_formulas.append(f)

    duplicate_headings = [
        {"heading": k, "pages": v}
        for k, v in seen_headings.items()
        if len(v) >= 2 and len(k) > 8
    ][:20]

    # Map against ENT spec sections
    spec_mapping = []
    missing_sections = []
    for slug, title, keywords in ENT_SPEC_SECTIONS:
        hits = []
        matched_pages = []
        for kw in keywords:
            if kw in full_text_lower:
                hits.append(kw)
        if hits:
            for p in pages:
                pl = p["raw_text"].lower()
                if any(kw in pl for kw in hits):
                    matched_pages.append(p["page_number"])
        covered = len(hits) >= 2
        entry = {
            "slug": slug,
            "title": title,
            "covered": covered,
            "keyword_hits": len(hits),
            "total_keywords": len(keywords),
            "matched_keywords": hits[:6],
            "sample_pages": matched_pages[:12],
        }
        spec_mapping.append(entry)
        if not covered:
            missing_sections.append(title)

    return {
        "page_count": len(pages),
        "total_chars": total_chars,
        "total_chunks": sum(len(p["chunks"]) for p in pages),
        "ocr_pages_count": len(ocr_pages),
        "ocr_pages": ocr_pages[:30],
        "image_pages": image_pages,
        "table_pages": table_pages,
        "formula_pages": formula_pages,
        "detected_headings": all_headings[:40],
        "extracted_terms_count": len(all_terms),
        "sample_terms": all_terms[:20],
        "detected_formulas": all_formulas[:25],
        "duplicate_topics": duplicate_headings,
        "spec_mapping": spec_mapping,
        "missing_sections": missing_sections,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("file_path", help="Path to document file")
    parser.add_argument("--type", dest="file_type", default="auto", choices=["auto", "pdf", "docx", "pptx", "txt", "image"])
    parser.add_argument("--output", dest="output_path", default="")
    args = parser.parse_args()

    path = Path(args.file_path)
    if not path.exists():
        print(json.dumps({"error": f"File not found: {path}"}, ensure_ascii=False))
        sys.exit(1)

    ext = path.suffix.lower()
    file_type = args.file_type
    if file_type == "auto":
        if ext == ".pdf":
            file_type = "pdf"
        elif ext == ".docx":
            file_type = "docx"
        elif ext == ".pptx":
            file_type = "pptx"
        elif ext == ".txt":
            file_type = "txt"
        elif ext in (".jpg", ".jpeg", ".png", ".webp"):
            file_type = "image"
        else:
            file_type = "txt"

    if file_type == "pdf":
        result = extract_pdf(path)
    elif file_type == "docx":
        result = extract_docx(path)
    elif file_type == "pptx":
        result = extract_pptx(path)
    elif file_type == "image":
        result = extract_image(path)
    else:
        result = extract_txt(path)

    report = build_analysis_report(result["pages"])
    payload = {
        "file_type": file_type,
        "metadata": result["metadata"],
        "analysis_report": report,
        "pages": result["pages"],
    }

    encoded = json.dumps(payload, ensure_ascii=False)
    if args.output_path:
        Path(args.output_path).write_text(encoded, encoding="utf-8")
        print(json.dumps({"ok": True, "output": args.output_path, "page_count": report["page_count"]}, ensure_ascii=False))
    else:
        print(encoded)


if __name__ == "__main__":
    main()
