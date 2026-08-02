# document-masker

> Mask sensitive data — emails, phone numbers, card numbers, SSN/IDs, and custom
> terms — in **`.docx`, `.pdf`, `.xlsx` and `.csv`** files. **100% offline.**

[![CI](https://github.com/pythonsst/document-masker/actions/workflows/ci.yml/badge.svg)](https://github.com/pythonsst/document-masker/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.9%2B-blue.svg)](https://www.python.org/)

Files never leave your machine — there is no server and no network call. Masked
copies are written next to the originals with a `_masked` suffix
(`invoice.pdf` → `invoice_masked.pdf`).

## Features

- **Auto-detects** emails, phone numbers, card numbers (Luhn-validated), SSNs,
  IPv4 addresses, MAC addresses, JWT tokens, API keys, TIN/EIN, IBAN, and ABA
  routing numbers (checksum-validated).
- **Label-based masking** for structured documents: mask the value after any
  label you flag (e.g. `Customer ID:`, `Passport Number:`, `Address:`). Ships
  with a `dte` preset covering utility/customer-account fields.
- **Custom regex** and literal **extra terms** (e.g. client names).
- **True PDF redaction** — sensitive text is *removed* from the PDF, not just
  hidden behind a black box.
- Choose the mask character (`X`, `x`, `*`, `#`) and whether to reveal the last
  4 digits of numbers.
- **GUI** (double-click friendly) and a scriptable **CLI**.
- **Browser UI** ([`web/`](web/)) — a Vite + React app that masks text and
  `.csv`/`.xlsx`/`.docx` files entirely client-side (nothing is uploaded).
- Ships as a single Windows **`.exe`** built automatically by GitHub Actions.

## Install

```bash
pip install document-masker           # from PyPI (once published)
# or, from source:
git clone https://github.com/pythonsst/document-masker.git
cd document-masker
pip install .
```

## Usage

### GUI

```bash
document-masker            # no arguments -> opens the window
# or
document-masker-gui
```

Tick what to mask, add any extra terms (names), then choose files.

### Command line

```bash
document-masker report.docx statement.pdf clients.xlsx
document-masker --extra "John Smith,Acme Corp" --mask-char "*" file.csv
document-masker --no-phone --no-keep-last4 file.pdf
```

Structured documents (mask labeled fields):

```bash
# Use the built-in DTE / utility preset:
document-masker --preset dte statement.docx

# Add your own labels and a custom ID pattern:
document-masker --labels "Customer ID,Passport Number" --regex "TICKET-\\d+" file.pdf
```

### Web UI (browser, 100% offline)

A Vite + React app in [`web/`](web/) with the same masking engine ported to
TypeScript. It masks text and `.csv` / `.xlsx` / `.docx` files **entirely in your
browser** — nothing is uploaded. (PDFs use the CLI for true redaction.)

Run it locally:

```bash
cd web
npm install
npm run dev          # open http://localhost:5173
```

Or build a static bundle you can host anywhere (or open offline from disk):

```bash
cd web
npm install
npm run build        # output in web/dist/
npm run preview      # serve the build locally to check it
```

Requires Node.js 18+. See [web/README.md](web/README.md) for details.

## Download the Windows app (no Python needed)

Grab `DocumentMaskingTool.exe` from the
[latest release](https://github.com/pythonsst/document-masker/releases/latest).
It's built automatically from source by GitHub Actions on every release.

## How masking works

Pattern detectors (with example output using the default `X`):

| Type    | In                    | Out                   |
|---------|-----------------------|-----------------------|
| Email   | `jane.doe@acme.io`    | `jaXXXXXX@aXXX.io`    |
| Phone   | `415-555-0198`        | `XXX-XXX-0198`        |
| Card    | `4111 1111 1111 1111` | `XXXX XXXX XXXX 1111` |
| SSN     | `123-45-6789`         | `XXX-XX-6789`         |
| IPv4    | `10.25.64.112`        | `XX.XX.XX.XXX`        |
| MAC     | `00:1A:2B:3C:4D:5E`   | `XX:XX:XX:XX:XX:XX`   |
| TIN/EIN | `92-7845123`          | `XX-XXX7845...`        |
| API key | `sk_test_51NxQ...`    | `XX_XXXX_XXXX...`      |
| JWT     | `eyJhbGci....sig`     | fully masked          |

Card numbers use the **Luhn** check and routing numbers use the **ABA** check,
so ordinary long numbers (order IDs, references) are left alone.

**Labeled fields** (via `--preset dte` or `--labels`) mask the value after a
label, which covers the fields that have no fixed pattern: names, Customer ID,
Business Partner (BP), Contract Account (CA), Date of Birth, Driver's License,
Address, Passport, Employee ID, Ticket / Invoice / Payment numbers, and more.

## Development

```bash
pip install -e ".[dev]"
pytest
ruff check .
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Limitations

- Old `.xls` (pre-2007 Excel) isn't supported — save as `.xlsx` first.
- Scanned/image PDFs have no text layer; run OCR first for those.
- Detection is pattern-based; always spot-check masked output before sharing.

## License

[MIT](LICENSE) © 2026 Shiv
