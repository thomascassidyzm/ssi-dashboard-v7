#!/usr/bin/env python3
"""
Find everyone who joined the Canolfan cohorts in the last 12 months,
and produce a PLAIN list (real emails) for you to use yourself.

How it works
  1. Reads the hashed monthly snapshots in reports_raw/ (pawb + iau).
     Anyone whose hash is in a snapshot dated BEFORE the cutoff is an
     existing learner. Anyone first seen on/after the cutoff is a joiner,
     and their "join month" is the first snapshot they appear in.
  2. Hashes the emails in the plain exports in ~/Downloads (report*.csv)
     exactly as anonymize.py does, and matches them back to the joiner
     hashes to get the real email / learner / cohort.

Usage
  cd ~/Desktop/canolfan
  canolfan_env/bin/python find_joiners.py
  canolfan_env/bin/python find_joiners.py --months 12 --out ~/Downloads/joiners.csv
  canolfan_env/bin/python find_joiners.py --plain ~/Downloads/report*.csv other.csv

The output has real emails, so it goes to ~/Downloads by default, NOT the
canolfan folder. Don't share it with Claude.
"""

import argparse
import glob
import hashlib
import re
from datetime import date, datetime
from pathlib import Path

import pandas as pd

HERE = Path(__file__).parent
DOWNLOADS = Path.home() / "Downloads"
SNAP_RE = re.compile(r"report-(pawb|iau)-(\d{2})\.(\d{2})\.(\d{4})\.csv$")


def hash_value(val):
    """Same as anonymize.py."""
    return hashlib.sha256(str(val).lower().strip().encode()).hexdigest()[:12]


def find_col(df, name):
    for c in df.columns:
        if c.lower().strip() == name:
            return c
    return None


def load_snapshots():
    snaps = []
    for f in sorted((HERE / "reports_raw").glob("report-*.csv")):
        m = SNAP_RE.search(f.name)
        if not m:
            continue
        kind, dd, mm, yyyy = m.groups()
        d = date(int(yyyy), int(mm), int(dd))
        df = pd.read_csv(f, dtype=str, encoding="utf-8")
        col = find_col(df, "email")
        if col is None:
            print(f"  ⚠ no Email column in {f.name}, skipped")
            continue
        hashes = set(df[col].dropna().str.strip()) - {""}
        snaps.append((d, kind, hashes))
    return sorted(snaps, key=lambda s: s[0])


def load_plain(files):
    """hash -> dict(email, learner, cohorts, source files)"""
    lookup = {}
    used = 0
    for f in files:
        p = Path(f)
        if p.name.endswith("_anon.csv"):
            continue
        try:
            df = pd.read_csv(p, dtype=str, encoding="utf-8")
        except Exception as e:
            print(f"  ⚠ couldn't read {p.name}: {e}")
            continue
        ecol = find_col(df, "email")
        if ecol is None:
            continue
        lcol = find_col(df, "learner")
        cohort = next((c for c in df.columns if "⟩" in c), "")
        cohort = cohort.split("⟩")[-1].strip() if cohort else ""
        df = df[df[ecol].notna() & (df[ecol].str.strip() != "")]
        # Skip files that are already hashed (12 hex chars)
        if len(df) and df[ecol].str.fullmatch(r"[0-9a-f]{12}").all():
            continue
        used += 1
        for _, row in df.iterrows():
            email = row[ecol].strip()
            h = hash_value(email)
            rec = lookup.setdefault(h, {"email": email, "learner": "", "cohorts": set(), "files": set()})
            if lcol and pd.notna(row[lcol]) and not rec["learner"]:
                rec["learner"] = str(row[lcol]).strip()
            if cohort:
                rec["cohorts"].add(cohort)
            rec["files"].add(p.name)
    print(f"Plain exports used: {used} file(s), {len(lookup)} unique emails")
    return lookup


def months_ago(d, n):
    y, m = d.year, d.month - n
    while m <= 0:
        m += 12
        y -= 1
    return date(y, m, min(d.day, 28))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--months", type=int, default=12, help="look-back window (default 12)")
    ap.add_argument("--plain", nargs="*", help="plain export CSVs (default ~/Downloads/report*.csv)")
    ap.add_argument("--out", default=str(DOWNLOADS / f"joiners_last_12_months_{date.today():%d_%m_%Y}.csv"))
    args = ap.parse_args()

    cutoff = months_ago(date.today(), args.months)
    print(f"Cutoff: {cutoff:%d.%m.%Y} (joiners = first seen in a snapshot on/after this)\n")

    snaps = load_snapshots()
    before = [s for s in snaps if s[0] < cutoff]
    after = [s for s in snaps if s[0] >= cutoff]
    if not before:
        print("⚠ No snapshot before the cutoff, so everyone would look new. Stopping.")
        return
    known = set().union(*(s[2] for s in before))
    print(f"Baseline: {len(before)} snapshots before cutoff (latest {before[-1][0]:%d.%m.%Y}), "
          f"{len(known)} existing learners")

    first_seen = {}  # hash -> (date, kind)
    for d, kind, hashes in after:
        for h in hashes - known:
            if h not in first_seen:
                first_seen[h] = (d, kind)
    print(f"Joiners since cutoff: {len(first_seen)}\n")

    # Per-month counts (by snapshot date first seen)
    counts = {}
    for d, kind in first_seen.values():
        counts.setdefault((d, kind), 0)
        counts[(d, kind)] += 1
    print("First seen in snapshot   group   new")
    for (d, kind), n in sorted(counts.items()):
        print(f"  {d:%d.%m.%Y}             {kind:<5}  {n:>5}")
    print()

    files = args.plain if args.plain else glob.glob(str(DOWNLOADS / "report*.csv")) + \
        glob.glob(str(DOWNLOADS / "Report*.csv"))
    lookup = load_plain(sorted(set(files)))

    rows, missing = [], 0
    for h, (d, kind) in sorted(first_seen.items(), key=lambda x: x[1][0]):
        rec = lookup.get(h)
        if rec is None:
            missing += 1
        rows.append({
            "email": rec["email"] if rec else "",
            "learner": rec["learner"] if rec else "",
            "first_seen_snapshot": d.strftime("%d.%m.%Y"),
            "group": kind,
            "cohorts_in_plain_export": "; ".join(sorted(rec["cohorts"])) if rec else "",
            "hash": h,
        })

    out = Path(args.out).expanduser()
    pd.DataFrame(rows).to_csv(out, index=False, encoding="utf-8")
    print(f"\nMatched to a plain email: {len(rows) - missing} / {len(rows)}")
    if missing:
        print(f"  {missing} joiners have no plain copy (not in any export you gave it); "
              f"they're in the file with just the hash.")
    print(f"Saved → {out}")
    print("This file has real emails. Keep it out of the canolfan folder / away from Claude.")


if __name__ == "__main__":
    main()
