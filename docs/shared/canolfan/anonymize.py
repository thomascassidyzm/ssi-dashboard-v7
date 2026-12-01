#!/usr/bin/env python3
"""
Anonymize CSV report files by hashing Learner and Email columns.
Run this before sharing files with Claude.

Usage:
  cd ~/Desktop/canolfan
  python3 anonymize.py                     # auto-finds all report*.csv in Downloads
  python3 anonymize.py file1.csv file2.csv  # specific files
  python3 anonymize.py ~/Downloads/*.csv    # glob

Handles Chrome's annoying "report (1).csv" filenames.
Creates _anon.csv versions alongside the originals.
"""

import pandas as pd
import hashlib
import sys
import glob
from pathlib import Path


DOWNLOADS = Path.home() / "Downloads"


def hash_value(val):
    """Hash a value to a short anonymous ID, preserving NaN/empty."""
    if pd.isna(val) or str(val).strip() == '':
        return val
    return hashlib.sha256(str(val).lower().strip().encode()).hexdigest()[:12]


def anonymize_file(filepath):
    """Anonymize Learner and Email columns in a CSV file."""
    path = Path(filepath)
    if not path.exists():
        print(f"  ✗ Not found: {path}")
        return None

    df = pd.read_csv(path, encoding='utf-8')

    # Find columns to hash (case-insensitive)
    cols_lower = {c.lower().strip(): c for c in df.columns}
    hashed = []

    for target in ['learner', 'email']:
        if target in cols_lower:
            col = cols_lower[target]
            df[col] = df[col].apply(hash_value)
            hashed.append(col)

    if not hashed:
        print(f"  ⚠ No Learner/Email columns found in {path.name}")
        print(f"    Columns: {list(df.columns)}")
        return None

    # Save anonymized version to canolfan directory (not Downloads)
    canolfan = Path(__file__).parent
    out_name = path.stem.replace(' ', '_') + '_anon.csv'
    out_path = canolfan / out_name
    df.to_csv(out_path, index=False, encoding='utf-8')
    print(f"  ✓ {path.name} → {out_path.name}  ({len(df)} rows, hashed: {', '.join(hashed)})")
    return str(out_path)


def find_report_csvs(max_age_days=7):
    """Find report*.csv files in Downloads from the last week."""
    from datetime import datetime, timedelta
    cutoff = datetime.now().timestamp() - (max_age_days * 86400)

    patterns = [
        str(DOWNLOADS / "report*.csv"),
        str(DOWNLOADS / "Report*.csv"),
    ]
    found = []
    for pattern in patterns:
        for f in glob.glob(pattern):
            if Path(f).stat().st_mtime >= cutoff:
                found.append(f)
    # Deduplicate and sort by modification time (newest first)
    return sorted(set(found), key=lambda f: Path(f).stat().st_mtime, reverse=True)


if __name__ == '__main__':
    if len(sys.argv) > 1:
        # Explicit files provided
        files = sys.argv[1:]
    else:
        # Auto-find in Downloads
        files = find_report_csvs()
        if files:
            print(f"Found {len(files)} report file(s) in Downloads:")
            for f in files:
                print(f"  📄 {Path(f).name}")
            print()
        else:
            print("No report*.csv files found in ~/Downloads")
            print("Usage: python3 anonymize.py file1.csv file2.csv ...")
            sys.exit(1)

    print("Anonymizing...\n")
    results = []
    for filepath in files:
        result = anonymize_file(filepath)
        if result:
            results.append(result)

    if results:
        print(f"\nDone — {len(results)} file(s) anonymized → saved to {Path(__file__).parent}")
        print("Safe to share with Claude.")
    else:
        print("\nNo files were anonymized.")
