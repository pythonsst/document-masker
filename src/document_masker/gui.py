"""Tkinter GUI for document-masker."""

from __future__ import annotations

import os

from .core import Masker, process
from .presets import PRESETS


def launch_gui() -> None:
    import tkinter as tk
    from tkinter import filedialog, ttk

    root = tk.Tk()
    root.title("Document Masking Tool")
    root.geometry("720x720")
    pad = {"padx": 12, "pady": 5}

    tk.Label(root, text="Document Masking Tool", font=("Segoe UI", 15, "bold")).pack(anchor="w", **pad)
    tk.Label(
        root,
        text="Mask sensitive data in .docx, .pdf, .xlsx and .csv files. Runs fully "
             "offline; masked copies are saved next to the originals with \"_masked\".",
        wraplength=680, justify="left", fg="#555",
    ).pack(anchor="w", padx=12)

    # ---- detector toggles ----
    opt = tk.LabelFrame(root, text="Auto-detect and mask", padx=10, pady=8)
    opt.pack(fill="x", **pad)
    toggles = [
        ("Emails", "email"), ("Phones", "phone"), ("Card numbers", "card"), ("SSN/ID", "ssn"),
        ("IP addresses", "ip"), ("MAC addresses", "mac"), ("JWT tokens", "jwt"),
        ("API keys", "apikey"), ("TIN/EIN", "tin"), ("IBAN", "iban"), ("Routing #", "routing"),
    ]
    vars_ = {}
    for i, (label, key) in enumerate(toggles):
        v = tk.BooleanVar(value=True)
        vars_[key] = v
        tk.Checkbutton(opt, text=label, variable=v).grid(row=i // 4, column=i % 4, sticky="w", padx=4)

    row2 = tk.Frame(opt)
    row2.grid(row=3, column=0, columnspan=4, sticky="w", pady=(8, 0))
    tk.Label(row2, text="Mask character:").pack(side="left")
    v_char = tk.StringVar(value="X")
    ttk.Combobox(row2, textvariable=v_char, width=4, state="readonly",
                 values=["X", "x", "*", "#", "●"]).pack(side="left", padx=(4, 16))
    v_keep = tk.BooleanVar(value=True)
    tk.Checkbutton(row2, text="Reveal last 4 digits", variable=v_keep).pack(side="left")

    # ---- labels / preset ----
    lab = tk.LabelFrame(root, text="Structured fields (mask the value after a label)", padx=10, pady=8)
    lab.pack(fill="x", **pad)
    prow = tk.Frame(lab)
    prow.pack(fill="x")
    tk.Label(prow, text="Preset:").pack(side="left")
    v_preset = tk.StringVar(value="(none)")
    ttk.Combobox(prow, textvariable=v_preset, width=12, state="readonly",
                 values=["(none)"] + sorted(PRESETS)).pack(side="left", padx=(4, 12))
    tk.Label(prow, text="e.g. \"dte\" enables Customer ID, BP, CA, Passport, etc.",
             fg="#555").pack(side="left")
    tk.Label(lab, text="Extra labels (comma-separated):").pack(anchor="w", pady=(6, 0))
    v_labels = tk.Entry(lab)
    v_labels.pack(fill="x")

    # ---- extra literal terms ----
    extra_frame = tk.Frame(root)
    extra_frame.pack(fill="x", **pad)
    tk.Label(extra_frame, text="Extra terms to mask (comma-separated, e.g. names):").pack(anchor="w")
    v_extra = tk.Entry(extra_frame)
    v_extra.pack(fill="x")

    btns = tk.Frame(root)
    btns.pack(fill="x", **pad)
    log = tk.Text(root, height=12, state="disabled", bg="#0f172a", fg="#e2e8f0")
    log.pack(fill="both", expand=True, padx=12, pady=(0, 12))
    log.tag_configure("ok", foreground="#34d399")
    log.tag_configure("warn", foreground="#fbbf24")
    log.tag_configure("err", foreground="#f87171")

    def write(msg, tag=None):
        log.configure(state="normal")
        log.insert("end", msg + "\n", tag or ())
        log.see("end")
        log.configure(state="disabled")

    def make_masker():
        labels = list(PRESETS[v_preset.get()]) if v_preset.get() in PRESETS else []
        labels += [s for s in v_labels.get().split(",") if s.strip()]
        kw = {k: v.get() for k, v in vars_.items()}
        return Masker(mask_char=v_char.get(), keep_last4=v_keep.get(),
                      extra_terms=v_extra.get().split(","), sensitive_labels=labels, **kw)

    def choose():
        files = filedialog.askopenfilenames(
            title="Choose documents to mask",
            filetypes=[("Supported", "*.docx *.pdf *.xlsx *.csv"), ("All files", "*.*")],
        )
        if not files:
            return
        masker = make_masker()
        for path in files:
            name = os.path.basename(path)
            try:
                dest, changed = process(path, masker)
                if changed:
                    write("✔ %s  →  %s" % (name, os.path.basename(dest)), "ok")
                else:
                    write("– %s: no sensitive data found (copy saved)." % name, "warn")
            except Exception as e:  # noqa: BLE001
                write("✗ %s: %s" % (name, e), "err")

    tk.Button(btns, text="Choose files to mask…", command=choose,
              bg="#38bdf8", fg="#04222e", font=("Segoe UI", 11, "bold"),
              padx=14, pady=8, relief="flat").pack(side="left")
    tk.Label(btns, text="  Masked copies are saved in the same folder.", fg="#555").pack(side="left")

    root.mainloop()


if __name__ == "__main__":
    launch_gui()
