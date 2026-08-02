# document-masker — web UI

A **browser-only** interface for document-masker, built with Vite + React + TypeScript.
The masking logic is a faithful TypeScript port of the Python core, so the output
matches the CLI. **Nothing is uploaded** — every file is parsed, masked, and
re-serialized in your browser.

## What it does

- **Live text panel** — paste text, see it masked instantly.
- **File masking** for `.csv`, `.xlsx`, and `.docx` (drag-drop or picker); the
  masked copy downloads with a `_masked` suffix.
- Same options as the CLI: detector toggles, mask character, reveal-last-4,
  `dte`/`utility`/`generic` presets, extra labels, literal terms, and a custom regex.

The DOCX processor edits every `<w:t>` text node (including text inside
hyperlinks), so it does **not** have the hyperlink-leak gap of the Python
run-based path.

## Not supported in the browser

- **PDF** — true redaction (removing the underlying text layer, not just covering
  it) isn't reliable client-side. Use the CLI: `document-masker file.pdf`.

## Develop

```bash
cd web
npm install
npm run dev       # http://localhost:5173
npm test          # parity tests mirroring the Python suite (20 tests)
npm run build     # static bundle in dist/ — host anywhere, or open offline
```

The build uses `base: './'`, so `dist/index.html` works when opened directly from
disk or served from any subpath.
