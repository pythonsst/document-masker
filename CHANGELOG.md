# Changelog

All notable changes to this project are documented here.
This project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]
### Added
- Browser UI in `web/` (Vite + React + TypeScript): masks text and
  `.csv`/`.xlsx`/`.docx` files entirely client-side — nothing is uploaded.
  The masking engine is a TypeScript port of the Python core with a parity test
  suite mirroring `tests/test_core.py`.
- The web `.docx` processor masks text inside hyperlinks (a gap in the Python
  run-based path).

## [1.0.0] - 2026-08-03
### Added
- Masking of emails, phone numbers, card numbers (Luhn-validated), SSN/IDs, and custom terms.
- Support for `.docx`, `.pdf`, `.xlsx` and `.csv` files.
- True PDF redaction — sensitive text is removed from the file, not just covered.
- Tkinter GUI and command-line interface.
- GitHub Actions to run tests and auto-build a Windows `.exe` on release.
