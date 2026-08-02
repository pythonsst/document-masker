"""End-to-end file tests. Skipped automatically if optional deps are absent."""


import pytest

from document_masker.core import Masker, process


def _write_docx(path):
    from docx import Document
    d = Document()
    d.add_paragraph("Email john.smith@company.com card 4111 1111 1111 1111 ssn 123-45-6789")
    d.save(path)


def _write_xlsx(path):
    from openpyxl import Workbook
    wb = Workbook()
    ws = wb.active
    ws.append(["john.smith@company.com", "4111111111111111", "123-45-6789"])
    wb.save(path)


def _write_pdf(path):
    import fitz
    doc = fitz.open()
    pg = doc.new_page()
    pg.insert_text((72, 100), "Email: john.smith@company.com", fontsize=12)
    pg.insert_text((72, 120), "Card: 4111 1111 1111 1111", fontsize=12)
    doc.save(path)
    doc.close()


def test_csv(tmp_path):
    p = tmp_path / "a.csv"
    p.write_text("name,email\nJohn,john.smith@company.com\n", encoding="utf-8")
    dest, changed = process(str(p), Masker())
    assert changed
    assert "john.smith@company.com" not in open(dest, encoding="utf-8").read()


def test_docx(tmp_path):
    pytest.importorskip("docx")
    p = tmp_path / "a.docx"
    _write_docx(str(p))
    dest, changed = process(str(p), Masker())
    assert changed
    from docx import Document
    text = "\n".join(par.text for par in Document(dest).paragraphs)
    assert "john.smith@company.com" not in text
    assert "4111 1111 1111 1111" not in text


def test_xlsx(tmp_path):
    pytest.importorskip("openpyxl")
    p = tmp_path / "a.xlsx"
    _write_xlsx(str(p))
    dest, changed = process(str(p), Masker())
    assert changed
    from openpyxl import load_workbook
    vals = [str(c.value) for row in load_workbook(dest).active.iter_rows() for c in row]
    assert "john.smith@company.com" not in vals


def test_pdf_true_redaction(tmp_path):
    fitz = pytest.importorskip("fitz")
    p = tmp_path / "a.pdf"
    _write_pdf(str(p))
    dest, changed = process(str(p), Masker())
    assert changed
    text = "".join(page.get_text() for page in fitz.open(dest))
    # underlying text must be GONE, not just covered
    assert "john.smith@company.com" not in text
    assert "4111" not in text
