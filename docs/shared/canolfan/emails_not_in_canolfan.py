#!/usr/bin/env python3
"""Find emails in a plain list that don't appear in any canolfan report.

Usage:
    python3 emails_not_in_canolfan.py <your_list.txt> [output.txt]

- Your list: one email per line (commas/semicolons/spaces also fine).
- Compares against every non-anonymised report in ~/Downloads (report*.csv).
- Matching ignores case and surrounding whitespace.
- Writes the unmatched emails (original spelling, original order, deduped)
  to the output file. Prints counts only, never addresses.
"""
import csv
import glob
import os
import re
import sys

EMAIL_RE = re.compile(r"[^\s,;<>\"']+@[^\s,;<>\"']+")

if len(sys.argv) < 2:
    sys.exit(__doc__)

list_path = sys.argv[1]
out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
    os.path.dirname(os.path.abspath(list_path)), "emails_not_in_canolfan.txt")

reports = sorted(glob.glob(os.path.expanduser("~/Downloads/report*.csv")))
if not reports:
    sys.exit("No report*.csv files found in ~/Downloads")

canolfan = set()
for path in reports:
    with open(path, newline="", encoding="utf-8-sig") as f:
        for row in csv.reader(f):
            for cell in row:
                for m in EMAIL_RE.findall(cell):
                    canolfan.add(m.strip().lower())

with open(list_path, encoding="utf-8-sig") as f:
    mine = EMAIL_RE.findall(f.read())

seen, missing = set(), []
for e in mine:
    key = e.strip().lower()
    if key in seen:
        continue
    seen.add(key)
    if key not in canolfan:
        missing.append(e.strip())

with open(out_path, "w", encoding="utf-8") as f:
    f.write("\n".join(missing) + ("\n" if missing else ""))

print(f"Reports scanned:            {len(reports)}")
print(f"Unique canolfan emails:     {len(canolfan)}")
print(f"Unique emails in your list: {len(seen)}")
print(f"Found in canolfan:          {len(seen) - len(missing)}")
print(f"NOT in canolfan:            {len(missing)}")
print(f"Written to: {out_path}")
