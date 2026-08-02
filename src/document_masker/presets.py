"""Reusable label sets for structured documents.

A preset is just a list of field labels whose *value* (text after "Label:")
should be masked. Use with ``Masker(sensitive_labels=PRESETS["dte"])`` or the
CLI ``--preset dte``.
"""

from __future__ import annotations

from .core import DEFAULT_LABELS

PRESETS = {
    # Utility / customer-account style documents (e.g. DTE Energy).
    "dte": list(DEFAULT_LABELS),
    "utility": list(DEFAULT_LABELS),
    # A conservative generic set of common PII labels.
    "generic": [
        "Name", "Customer Name", "Full Name", "Address", "Date of Birth", "DOB",
        "Account Number", "Bank Account", "Routing Number", "Employee ID",
        "Passport Number", "Passport", "TIN", "Invoice Number",
    ],
}
