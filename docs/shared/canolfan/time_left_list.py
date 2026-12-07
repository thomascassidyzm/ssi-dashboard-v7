#!/usr/bin/env python3
"""Canolfan 'time left' list (cs #427): old-app Canolfan learners who joined from 1 Sep 2026.

Joiners = hashed email codes present in a later monthly snapshot (reports_raw/report-pawb-01.{10,11,12}.2026.csv)
and absent from the 1 Sep baseline (report-pawb-01.09.2026.csv): 726 as of 1 Dec. Kai leeway (7 Dec): the 86
added between the 1 Aug and 1 Sep snapshots are included too (join date unclear at the edge) = 812 codes,
in joiners_since_2026-09-01_codes.txt (codes only: sha256(lower(trim(email)))[:12], same as anonymize.py).

The snapshots hold no plaintext email, so turning codes into addresses needs the RAW SSiW admin downloads
(the un-anonymised report (N).csv files, any month from Oct on; the 1 Dec OldCohorts ones carry all 726):

  python3 time_left_list.py --out ~/canolfan-time-left.csv "~/Downloads/report (31).csv" "~/Downloads/report (32).csv" ...

Writes email,name,signup_date (signup_date empty: the snapshots carry no registration date) with mode 600,
and prints how many codes it could not resolve. Youth (file 28 / report-iau) had no joiners since 1 Sep.
"""
import argparse, csv, hashlib, os, sys
from pathlib import Path

HERE = Path(__file__).parent


def code(email):
    return hashlib.sha256(email.lower().strip().encode()).hexdigest()[:12]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('raw', nargs='+', help='raw (un-anonymised) SSiW admin report CSVs')
    ap.add_argument('--codes', default=str(HERE / 'joiners_since_2026-09-01_codes.txt'))
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    want = set(Path(a.codes).read_text().split())
    found = {}
    for p in a.raw:
        with open(os.path.expanduser(p), encoding='utf-8') as f:
            for r in csv.DictReader(f):
                cols = {k.lower().strip(): v for k, v in r.items() if k}
                e = (cols.get('email') or '').strip()
                if e and code(e) in want and code(e) not in found:
                    found[code(e)] = (e.lower(), (cols.get('learner') or '').strip())
    fd = os.open(os.path.expanduser(a.out), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['email', 'name', 'signup_date'])
        for e, n in sorted(found.values()):
            w.writerow([e, n, ''])
    print(f'{len(found)} of {len(want)} joiners resolved -> {a.out}; {len(want) - len(found)} unresolved', file=sys.stderr)


if __name__ == '__main__':
    main()
