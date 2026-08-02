"""Core masking logic and per-format file processors.

Optional dependencies (python-docx, openpyxl, PyMuPDF) are imported lazily
inside the processors, so importing this module never fails.
"""

from __future__ import annotations

import csv
import os
import re
from typing import Iterable, Optional, Tuple

# --------------------------------------------------------------------- checksums


def luhn(digits: str) -> bool:
    """True if ``digits`` passes the Luhn checksum (valid card number)."""
    total, alt = 0, False
    for ch in reversed(digits):
        if not ch.isdigit():
            continue
        d = ord(ch) - 48
        if alt:
            d *= 2
            if d > 9:
                d -= 9
        total += d
        alt = not alt
    return total % 10 == 0


def aba_checksum(digits: str) -> bool:
    """True if a 9-digit string is a valid ABA routing number."""
    if len(digits) != 9 or not digits.isdigit():
        return False
    d = [int(c) for c in digits]
    return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 == 0


# ---------------------------------------------------------------- pattern table
# Each detector: (name, compiled_regex, handler) where handler is one of
# "digits" (mask digits, optionally keep last 4) or "token" (mask all alnum).

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
CARD_RE = re.compile(r"\b(?:\d[ -]?){13,19}\b")
PHONE_RE = re.compile(r"(?:\+?\d{1,3}[ .\-]?)?\(?\d{2,4}\)?[ .\-]?\d{3}[ .\-]?\d{4}\b")
IPV4_RE = re.compile(r"\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b")
MAC_RE = re.compile(r"\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b")
JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b")
APIKEY_RE = re.compile(r"\b(?:sk|pk|rk|api|key)[_-](?:test|live)?[_-]?[A-Za-z0-9]{12,}\b")
TIN_RE = re.compile(r"\b\d{2}-\d{7}\b")           # US EIN / TIN
IBAN_RE = re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b")
ROUTING_RE = re.compile(r"\b\d{9}\b")

# Default labels whose *value* (the text after "Label:") should be masked.
DEFAULT_LABELS: Tuple[str, ...] = (
    "Customer Name", "Customer ID", "Business Partner", "BP",
    "Contract Account", "CA", "Contract Number", "Service Agreement",
    "Date of Birth", "DOB", "Driver's License", "Drivers License",
    "Address", "Bank Account", "Routing Number", "Invoice Number",
    "Payment Reference", "Service Point ID", "Premise Number",
    "Meter Number", "Installation Number", "Employee ID", "Employee Name",
    "Assigned Employee", "Support Engineer", "Manager", "Ticket Number",
    "Change Request", "Passport Number", "Passport", "TIN", "Hostname",
    "Account Number", "Name",
)


class Masker:
    """Configurable text masker. Call :meth:`mask` on any string."""

    def __init__(
        self,
        email: bool = True,
        phone: bool = True,
        card: bool = True,
        ssn: bool = True,
        ip: bool = True,
        mac: bool = True,
        jwt: bool = True,
        apikey: bool = True,
        tin: bool = True,
        iban: bool = True,
        routing: bool = True,
        keep_last4: bool = True,
        mask_char: str = "X",
        extra_terms: Optional[Iterable[str]] = None,
        sensitive_labels: Optional[Iterable[str]] = None,
        custom_patterns: Optional[Iterable[str]] = None,
    ) -> None:
        self.email = email
        self.phone = phone
        self.card = card
        self.ssn = ssn
        self.ip = ip
        self.mac = mac
        self.jwt = jwt
        self.apikey = apikey
        self.tin = tin
        self.iban = iban
        self.routing = routing
        self.keep_last4 = keep_last4
        self.mask_char = (mask_char or "X")[0]
        self.extra_terms = [t.strip() for t in (extra_terms or []) if t and t.strip()]
        self.sensitive_labels = [s.strip() for s in (sensitive_labels or []) if s and s.strip()]
        self.custom_patterns = [re.compile(p) for p in (custom_patterns or []) if p]
        self._label_res = [
            re.compile(r"(?im)^(\s*" + re.escape(lbl) + r"\s*[:=\-]\s*)(\S.*?)\s*$")
            for lbl in self.sensitive_labels
        ]

    # -- helpers --
    def _rep(self, n: int) -> str:
        return self.mask_char * max(n, 0)

    def _mask_digits(self, match: str) -> str:
        total = sum(c.isdigit() for c in match)
        upto = max(total - 4, 0) if self.keep_last4 else total
        out, di = [], 0
        for ch in match:
            if ch.isdigit():
                di += 1
                out.append(self.mask_char if di <= upto else ch)
            else:
                out.append(ch)
        return "".join(out)

    def _mask_token(self, match: str) -> str:
        """Mask every alphanumeric char, keeping separators (for IP/MAC/JWT/keys)."""
        return "".join(self.mask_char if c.isalnum() else c for c in match)

    def _mask_email(self, m: "re.Match[str]") -> str:
        user, domain = m.group(0).split("@", 1)
        mu = (user[0] + self.mask_char) if len(user) <= 2 else user[:2] + self._rep(min(len(user) - 2, 6))
        parts = domain.split(".")
        md = (parts[0][:1] or "") + self._rep(max(len(parts[0]) - 1, 1))
        if len(parts) > 1:
            md += "." + ".".join(parts[1:])
        return mu + "@" + md

    # -- main entry --
    def mask(self, text) -> str:
        if text is None or text == "":
            return text
        t = str(text)

        # High-specificity structured tokens first (contain . _ - that others eat)
        if self.jwt:
            t = JWT_RE.sub(lambda m: self._mask_token(m.group(0)), t)
        if self.apikey:
            t = APIKEY_RE.sub(lambda m: self._mask_token(m.group(0)), t)
        if self.email:
            t = EMAIL_RE.sub(self._mask_email, t)
        if self.mac:
            t = MAC_RE.sub(lambda m: self._mask_token(m.group(0)), t)
        if self.ip:
            t = IPV4_RE.sub(lambda m: self._mask_token(m.group(0)), t)
        if self.ssn:
            t = SSN_RE.sub(lambda m: self._mask_digits(m.group(0)), t)
        if self.tin:
            t = TIN_RE.sub(lambda m: self._mask_digits(m.group(0)), t)
        if self.iban:
            t = IBAN_RE.sub(lambda m: self._mask_token(m.group(0)), t)
        if self.card:
            def _card(m):
                d = re.sub(r"\D", "", m.group(0))
                return self._mask_digits(m.group(0)) if 13 <= len(d) <= 19 and luhn(d) else m.group(0)
            t = CARD_RE.sub(_card, t)
        if self.routing:
            def _routing(m):
                return self._mask_digits(m.group(0)) if aba_checksum(m.group(0)) else m.group(0)
            t = ROUTING_RE.sub(_routing, t)
        if self.phone:
            t = PHONE_RE.sub(lambda m: self._mask_digits(m.group(0)), t)

        # Custom user regexes
        for pat in self.custom_patterns:
            t = pat.sub(lambda m: self._mask_token(m.group(0)), t)

        # Label-based: mask the value after "Label:" on a line
        for rx in self._label_res:
            t = rx.sub(lambda m: m.group(1) + self._rep(len(m.group(2))), t)

        # Literal extra terms (names, company names, ...)
        for term in self.extra_terms:
            t = re.sub(re.escape(term), lambda m: self._rep(len(m.group(0))), t, flags=re.IGNORECASE)
        return t

    def changed(self, text) -> bool:
        if text is None or text == "":
            return False
        return self.mask(text) != str(text)


# ------------------------------------------------------------- file processors

SUPPORTED_EXTS = (".csv", ".xlsx", ".docx", ".pdf")


def out_path(path: str, suffix: str = "_masked") -> str:
    root, ext = os.path.splitext(path)
    return root + suffix + ext


def process_csv(path: str, masker: Masker) -> Tuple[str, bool]:
    with open(path, "r", newline="", encoding="utf-8", errors="replace") as f:
        rows = list(csv.reader(f))
    changed = False
    for r in rows:
        for i, cell in enumerate(r):
            m = masker.mask(cell)
            if m != cell:
                r[i] = m
                changed = True
    dest = out_path(path)
    with open(dest, "w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows(rows)
    return dest, changed


def process_xlsx(path: str, masker: Masker) -> Tuple[str, bool]:
    from openpyxl import load_workbook

    wb = load_workbook(path)
    changed = False
    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for cell in row:
                if cell.value is None:
                    continue
                original = str(cell.value)
                m = masker.mask(original)
                if m != original:
                    cell.value = m
                    changed = True
    dest = out_path(path)
    wb.save(dest)
    return dest, changed


def process_docx(path: str, masker: Masker) -> Tuple[str, bool]:
    from docx import Document

    doc = Document(path)
    changed = False

    def do_paragraph(p) -> bool:
        full = p.text
        if not full or not masker.changed(full):
            return False
        masked = masker.mask(full)
        if p.runs:
            p.runs[0].text = masked
            for r in p.runs[1:]:
                r.text = ""
        else:
            p.add_run(masked)
        return True

    def walk(container) -> None:
        nonlocal changed
        for p in container.paragraphs:
            if do_paragraph(p):
                changed = True
        for table in container.tables:
            for row in table.rows:
                for cell in row.cells:
                    walk(cell)

    walk(doc)
    for section in doc.sections:
        for hf in (section.header, section.footer):
            for p in hf.paragraphs:
                if do_paragraph(p):
                    changed = True

    dest = out_path(path)
    doc.save(dest)
    return dest, changed


def process_pdf(path: str, masker: Masker) -> Tuple[str, bool]:
    import fitz  # PyMuPDF

    doc = fitz.open(path)
    changed = False
    for page in doc:
        for block in page.get_text("dict").get("blocks", []):
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    text = span.get("text", "")
                    if text and masker.changed(text):
                        page.add_redact_annot(fitz.Rect(span["bbox"]), fill=(0, 0, 0))
                        changed = True
        page.apply_redactions()  # truly removes underlying text
    dest = out_path(path)
    doc.save(dest, garbage=4, deflate=True)
    doc.close()
    return dest, changed


def process(path: str, masker: Masker) -> Tuple[str, bool]:
    """Mask ``path`` and write a ``*_masked`` copy. Returns (dest_path, changed)."""
    ext = os.path.splitext(path)[1].lower()
    if ext == ".csv":
        return process_csv(path, masker)
    if ext == ".xlsx":
        return process_xlsx(path, masker)
    if ext == ".docx":
        return process_docx(path, masker)
    if ext == ".pdf":
        return process_pdf(path, masker)
    raise ValueError("Unsupported file type: %s" % (ext or "(none)"))
