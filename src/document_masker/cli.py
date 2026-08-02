"""Command-line interface: ``document-masker file1 file2 ...``."""

from __future__ import annotations

import argparse
import sys

from . import __version__
from .core import SUPPORTED_EXTS, Masker, process
from .presets import PRESETS


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="document-masker",
        description="Mask sensitive data (emails, phones, cards, SSNs, IPs, MACs, "
                    "JWTs, API keys, TIN, IBAN, routing numbers, plus labeled fields) "
                    "in .docx, .pdf, .xlsx and .csv files. Runs fully offline.",
    )
    p.add_argument("files", nargs="*", help="files to mask (%s)" % ", ".join(SUPPORTED_EXTS))
    # toggles to turn detectors OFF
    for name in ("email", "phone", "card", "ssn", "ip", "mac", "jwt", "apikey",
                 "tin", "iban", "routing"):
        p.add_argument("--no-%s" % name, action="store_true", help="do not mask %s" % name)
    p.add_argument("--mask-char", default="X", help="character used for masking (default: X)")
    p.add_argument("--no-keep-last4", action="store_true", help="hide the last 4 digits too")
    p.add_argument("--extra", default="", help="comma-separated literal terms to mask (e.g. names)")
    p.add_argument("--labels", default="", help="comma-separated labels; mask the value after each")
    p.add_argument("--preset", choices=sorted(PRESETS), help="use a built-in label set (e.g. dte)")
    p.add_argument("--regex", action="append", default=[], help="custom regex to mask (repeatable)")
    p.add_argument("--gui", action="store_true", help="launch the graphical interface")
    p.add_argument("--version", action="version", version="%(prog)s " + __version__)
    return p


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)

    if args.gui or not args.files:
        from .gui import launch_gui
        launch_gui()
        return 0

    labels = list(PRESETS[args.preset]) if args.preset else []
    labels += [s for s in args.labels.split(",") if s.strip()]

    masker = Masker(
        email=not args.no_email, phone=not args.no_phone, card=not args.no_card,
        ssn=not args.no_ssn, ip=not args.no_ip, mac=not args.no_mac,
        jwt=not args.no_jwt, apikey=not args.no_apikey, tin=not args.no_tin,
        iban=not args.no_iban, routing=not args.no_routing,
        keep_last4=not args.no_keep_last4, mask_char=args.mask_char,
        extra_terms=args.extra.split(","), sensitive_labels=labels,
        custom_patterns=args.regex,
    )
    rc = 0
    for path in args.files:
        try:
            dest, changed = process(path, masker)
            print(("MASKED " if changed else "COPIED ") + dest)
        except Exception as e:  # noqa: BLE001
            print("ERROR  %s: %s" % (path, e), file=sys.stderr)
            rc = 1
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
