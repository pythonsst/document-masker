# Contributing

Thanks for your interest in improving document-masker!

## Development setup

```bash
git clone https://github.com/pythonsst/document-masker.git
cd document-masker
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"
pytest
```

## Guidelines

- Add or update tests in `tests/` for any behaviour change — masking is
  security-sensitive, so untested changes won't be merged.
- Run `ruff check .` before opening a PR.
- Keep the core (`core.py`) free of GUI/CLI imports so it stays importable
  everywhere.
- Update `CHANGELOG.md` under an "Unreleased" heading.

## Reporting issues

Please include the file type, the pattern that was missed or over-masked, and
a **non-sensitive** minimal example that reproduces it.
