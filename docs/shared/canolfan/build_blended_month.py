#!/usr/bin/env python3
"""
Canolfan monthly return, BLENDED old app + new app, per learner (cs #539, November 2026).

No database, no emails: reads only anonymised files (hashed codes, as anonymize.py makes them). A raw
old-app file passed in is hashed in memory with anonymize.py's own hash_value and saved as *_anon.csv.

METHOD (settled with Kai, 1 Dec 2026):
 1. Old-app files are running totals. Per learner, per COURSE: month = this snapshot - last snapshot,
    floored at 0. A course's snapshot is the higher of its Pawb0 and OldCohorts files. Then the higher
    of North vs South for that learner (doing the same material twice does not move them further; the
    new app's foldCourseTotals uses the same rule).
 2. Add the learner's new-app month minutes (different sessions in a different app, so ADD).
    Joined by the hashed email code; a new-app learner with several addresses matches on any of them.
 3. Thresholds >5, >60, >100 (strictly greater) and the >3 average are counted per learner on the
    blended figure, never by adding two apps' counts.
 4. YOUTH is reported separately and EXCLUDED from the adult figures. Youth = everyone in the old
    youth group (OldCohorts 2024_06 16-24) + new-app learners who ticked 16-25.
 5. Cumulative and financial-year rows continue Kai's own chain over reports_raw/ (reproduces the
    October 2026 cells exactly): per learner, first snapshot + sum of positive monthly steps; FY = sum
    of positive steps since report-pawb-02.04.2026. This month's blended minutes are added on top.

Run it through rerun_nov_2026.sh (one step). Direct use:
  python3 build_blended_month.py --south-oldcohorts FILE --newapp-rows FILE --out-dir taenlen_monitro
Without --south-oldcohorts or --newapp-rows the workbook is written PROVISIONAL and says so.
"""
import argparse
import hashlib
import re
import sys
from datetime import datetime
from pathlib import Path

import pandas as pd
import openpyxl

HERE = Path(__file__).resolve().parent

# The files for this month. North/South fixed by the chains (each file grows from its predecessor with
# 0 drops; the cross pairing drops for ~1/4 of learners) and by Kai's check on report 30 (south).
PREV = {'north': ['report_(24)_anon.csv', 'report_(25)_anon.csv'],   # 1 Nov: OldCohorts N, Pawb0 N
        'south': ['report_(26)_anon.csv', 'report_(27)_anon.csv'],   # 1 Nov: OldCohorts S, Pawb0 S
        'youth': ['report_(23)_anon.csv']}
NOW = {'north': ['report_(31)_anon.csv', 'report_(29)_anon.csv'],    # 1 Dec: OldCohorts N, Pawb0 N
       'south': ['report_(32)_anon.csv', 'report_(30)_anon.csv'],    # 1 Dec: OldCohorts S (arrived 1 Dec), Pawb0 S
       'youth': ['report_(28)_anon.csv']}
MONTH = 'Tachwedd'          # column J on Templed Adrodd
COL = 10
SNAP_DATE = '01.12.2026'
FY_BASE = '02.04.2026'
TEMPLATE = HERE / 'taenlen_monitro' / '2026-27_Taenlen_Fonito_SSiW_11_11_2026.xlsx'
NEW_FROM, NEW_TO = '2026-11-01', '2026-11-30'


def hash_value(val):
    """anonymize.py's hash_value, verbatim rule: sha256(lower(strip)) first 12 hex."""
    return hashlib.sha256(str(val).lower().strip().encode()).hexdigest()[:12]


def load_old(path):
    """One anonymised old-app report → Series code → minutes (max over repeated rows; averages dropped)."""
    df = pd.read_csv(path, encoding='utf-8')
    df = df.iloc[:, [2, 3]]
    df.columns = ['code', 'm']
    df = df.dropna(subset=['code'])
    df = df[df['code'].astype(str).str.strip() != '']
    df = df[~df['code'].astype(str).str.contains('Average', case=False)]
    if df['code'].astype(str).str.contains('@').any():
        sys.exit(f'{path} still carries email addresses: anonymise it first (the rerun script does)')
    df['m'] = pd.to_numeric(df['m'], errors='coerce').fillna(0)
    return df.groupby('code')['m'].max()


def anonymise_raw(path):
    """A raw download (emails) → hashed copy beside this script; returns the anon path. Emails never leave memory."""
    path = Path(path)
    df = pd.read_csv(path, encoding='utf-8')
    for c in df.columns:
        if c.strip().lower() in ('learner', 'email'):
            df[c] = df[c].apply(lambda v: v if pd.isna(v) or str(v).strip() == '' else hash_value(v))
    m = re.search(r'report[ _]?\(?(\d+)\)?', path.name)
    out = HERE / (f'report_({m.group(1)})_anon.csv' if m else path.stem.replace(' ', '_') + '_anon.csv')
    df.to_csv(out, index=False, encoding='utf-8')
    return out


def union_max(files):
    s = [load_old(HERE / f) for f in files]
    return pd.concat(s, axis=1).max(axis=1) if s else pd.Series(dtype=float)


def chain(group):
    """Kai's reports_raw chain: per learner first snapshot + sum of positive steps; FY from FY_BASE."""
    def d(f):
        return datetime.strptime(re.search(r'(\d\d\.\d\d\.\d{4})', f.name).group(1), '%d.%m.%Y')
    files = sorted((HERE / 'reports_raw').glob(f'report-{group}-*.csv'), key=d)
    files = [f for f in files if d(f) < datetime.strptime(SNAP_DATE, '%d.%m.%Y')]
    snaps = [load_old(f) for f in files]
    M = pd.concat(snaps, axis=1)
    M.columns = [f.name for f in files]
    F = M.fillna(0)
    steps = F.diff(axis=1).iloc[:, 1:].clip(lower=0)
    cum = F.iloc[:, 0] + steps.sum(axis=1)
    i = [k for k, f in enumerate(files) if FY_BASE in f.name][0]
    fy = steps.iloc[:, i:].sum(axis=1)                       # steps after the FY base snapshot
    fy_pop = set(M.index[M.iloc[:, i:].notna().any(axis=1)])
    last2 = set(M.index[M.iloc[:, -2:].notna().any(axis=1)])
    return cum, fy, fy_pop, last2, M.iloc[:, -1]


def stats(v):
    v = pd.Series(v, dtype=float)
    o3 = v[v > 3]
    return dict(n=len(v), g5=int((v > 5).sum()), g60=int((v > 60).sum()), g100=int((v > 100).sum()),
                avg=round(v.mean(), 1) if len(v) else 0.0, avg3=round(o3.mean(), 1) if len(o3) else 0.0,
                total=round(v.sum(), 1))


def txt(s):
    return (f"5 munud: {s['g5']}, 60 munud: {s['g60']}, 100 munud: {s['g100']}. "
            f"Cyfartaledd: {s['avg']:.1f} munud (pawb), {s['avg3']:.1f} munud (dros 3 munud)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--south-oldcohorts', help='OldCohorts 2023_12 Pawb, SOUTHERN course, 1 Dec (raw or anon)')
    ap.add_argument('--newapp-rows', help='hashed per-learner rows from tools/cohort-usage/hashed-rows.mjs')
    ap.add_argument('--newapp-summary', help='key,value CSV of report.mjs figures for the same window: aggregates only, quoted in the notes while rows are missing')
    ap.add_argument('--out-dir', default=str(HERE / 'taenlen_monitro'))
    a = ap.parse_args()

    gaps = []
    if a.south_oldcohorts:
        p = Path(a.south_oldcohorts)
        head = p.read_text(encoding='utf-8').splitlines()[0]
        if 'OldCohorts' not in head or '2023_12' not in head:
            sys.exit(f'{p.name} is not an OldCohorts 2023_12 Pawb download (header: {head.split(",")[0]})')
        anon = anonymise_raw(p) if '@' in p.read_text(encoding='utf-8') else p
        NOW['south'][0] = anon.name if anon.parent == HERE else str(anon)   # replaces the default OldCohorts S file
    if not (HERE / NOW['south'][0]).exists():
        gaps.append('south_oldcohorts')
        NOW['south'] = NOW['south'][1:]

    prev = {k: union_max(v) for k, v in PREV.items()}
    now = {k: union_max(v) for k, v in NOW.items()}

    # 1. per course month, floored at 0; a learner missing from this month's course files counts 0.
    def course_month(c):
        idx = prev[c].index.union(now[c].index)
        n, p = now[c].reindex(idx), prev[c].reindex(idx).fillna(0)
        missing = n.isna() & prev[c].reindex(idx).notna()
        dropped = (n < p - 1e-6) & n.notna()
        return (n.fillna(p) - p).clip(lower=0), int(missing.sum()), int(dropped.sum())
    north, miss_n, drop_n = course_month('north')
    south, miss_s, drop_s = course_month('south')
    youth_old, miss_y, drop_y = course_month('youth')
    allc = north.index.union(south.index)
    old_pawb = pd.concat([north.reindex(allc), south.reindex(allc)], axis=1).max(axis=1).fillna(0)
    both_courses = int(((north.reindex(allc).fillna(0) > 0) & (south.reindex(allc).fillna(0) > 0)).sum())
    sum_minus_max = float((north.reindex(allc).fillna(0) + south.reindex(allc).fillna(0) - old_pawb).sum())

    cum_p, fy_p, fy_pop_p, last2_p, _ = chain('pawb')
    cum_y, fy_y, fy_pop_y, last2_y, _ = chain('iau')

    # 2. new app
    new = pd.DataFrame(columns=['key', 'youth', 'm'])
    new_info = {}
    if a.newapp_rows:
        nr = pd.read_csv(a.newapp_rows, dtype={'codes': str})
        nr['codes'] = nr['codes'].fillna('')
        n_all = len(nr)
        nr = nr[nr['enrolled_on'] <= NEW_TO]
        n_dec = n_all - len(nr)
        n_staff = int(nr['staff'].sum())
        nr = nr[nr['staff'] == 0].reset_index(drop=True)
        old_codes = set(old_pawb.index) | set(now['youth'].index) | set(prev['youth'].index) | set(cum_p.index)
        keys, multi_hit = [], 0
        for i, codes in enumerate(nr['codes']):
            cs = [c for c in codes.split('|') if c]
            hit = [c for c in cs if c in old_codes]
            multi_hit += len(hit) > 1
            keys.append(hit[0] if hit else (cs[0] if cs else f'newapp-nocode-{i}'))
        new = pd.DataFrame({'key': keys, 'youth': nr['youth_16_25'].astype(int), 'm': nr['month_minutes'].astype(float)})
        dup_keys = int(new['key'].duplicated().sum())
        new = new.groupby('key').agg(youth=('youth', 'max'), m=('m', 'sum'))  # two new accounts on one code: same person
        new_info = dict(rows=n_all, enrolled_after_month=n_dec, staff_removed=n_staff, learners=len(new),
                        multi_code_hits=multi_hit, two_accounts_one_code=dup_keys,
                        total=round(new['m'].sum(), 1))
    else:
        gaps.append('newapp_rows')
        new = new.set_index('key')

    # 4. youth set, then the adult population
    youth_codes = set(prev['youth'].index) | set(now['youth'].index) | set(new.index[new['youth'] == 1])
    old_pawb_pop = set(old_pawb.index)   # registered = everyone in last or this snapshot, as Kai's generator
    adult_pop = sorted((old_pawb_pop | set(new.index)) - youth_codes)
    youth_pop = sorted(youth_codes)

    def blended(pop, old_series_list):
        idx = pd.Index(pop)
        olds = [s.reindex(idx).fillna(0) for s in old_series_list]
        o = pd.concat(olds, axis=1).max(axis=1) if olds else pd.Series(0.0, index=idx)
        n = new['m'].reindex(idx).fillna(0) if len(new) else pd.Series(0.0, index=idx)
        return o, n, o + n

    o_a, n_a, b_a = blended(adult_pop, [old_pawb])
    o_y, n_y, b_y = blended(youth_pop, [old_pawb, youth_old])
    new_set = set(new.index)
    old_youth_set = set(prev['youth'].index) | set(now['youth'].index)
    overlap_a = sum(1 for k in adult_pop if k in old_pawb_pop and k in new_set)
    overlap_y = sum(1 for k in youth_pop if (k in old_youth_set or k in old_pawb_pop) and k in new_set)
    idx = pd.Index(adult_pop)
    cum_a = cum_p.reindex(idx).fillna(0) + o_a + n_a
    fy_a_pop = sorted((fy_pop_p | set(adult_pop)) - youth_codes)
    fyi = pd.Index(fy_a_pop)
    fy_a = fy_p.reindex(fyi).fillna(0) + b_a.reindex(fyi).fillna(0)

    S = dict(adult_month=stats(b_a), adult_old=stats(o_a), adult_new=stats(n_a), adult_cum=stats(cum_a),
             adult_fy=stats(fy_a), youth_month=stats(b_y), youth_old=stats(o_y), youth_new=stats(n_y))
    reg_a, reg_y = len(adult_pop), len(youth_pop)
    provisional = bool(gaps)

    # ── highlights (good news for Kai's meetings; anonymised: counts and minutes only, never a code) ──
    H = []
    if new_info:
        everyone = pd.Index(sorted(set(adult_pop) | set(youth_pop)))
        o_all = pd.concat([o_a, o_y]).groupby(level=0).max().reindex(everyone).fillna(0)
        n_all = new['m'].reindex(everyone).fillna(0)
        b_all = o_all + n_all
        old_hist = set(cum_p.index) | set(cum_y.index) | old_pawb_pop | old_youth_set
        tot_o, tot_n = o_all.sum(), n_all.sum()
        both_active = int(((o_all > 0) & (n_all > 0)).sum())
        moved = int(sum(1 for k in everyone if k in old_hist and n_all[k] > 0))
        fresh = int(sum(1 for k in everyone if k not in old_hist and n_all[k] > 0))
        top = b_all.sort_values(ascending=False).head(5)
        H += [
            f"November listening: {tot_o + tot_n:,.0f} minutes ({(tot_o + tot_n) / 60:,.0f} hours) across both apps; "
            f"the new app carried {100 * tot_n / (tot_o + tot_n):.0f}% of it in its first month ({tot_n:,.0f} min new vs {tot_o:,.0f} min old).",
            f"{S['adult_month']['g60'] + S['youth_month']['g60']} learners passed 60 minutes in November and "
            f"{S['adult_month']['g100'] + S['youth_month']['g100']} passed 100 minutes "
            f"(adults {S['adult_month']['g60']} and {S['adult_month']['g100']}; youth {S['youth_month']['g60']} and {S['youth_month']['g100']}).",
            f"{S['adult_month']['g5'] + S['youth_month']['g5']} learners did more than 5 minutes in November (October, old app only: 231 adults, 2 youth).",
            'Top learners by November minutes (both apps): ' + '; '.join(f'one learner: {v:,.0f} minutes' for v in top.values) + '.',
            f"{int((n_all > 0).sum())} learners played in the new app in November: {moved} of them already had old-app history "
            f"(moved across), and {fresh} were not in the old-app Canolfan lists at all (new to the scheme).",
            f"{both_active} learners were active in BOTH apps in November.",
            f"Youth: {int((n_y > 0).sum())} young learners played in the new app (old youth group: {int((o_y > 0).sum())} active); "
            f"{S['youth_month']['g5']} passed 5 minutes, {S['youth_month']['g60']} passed 60, {S['youth_month']['g100']} passed 100; "
            f"top young learner: {b_y.max():,.0f} minutes.",
        ]
    else:
        H.append('Highlights need the new-app rows.')

    # ── workbook ──
    wb = openpyxl.load_workbook(TEMPLATE)
    ws = wb['Templed Adrodd']
    tag = '[DROS DRO] ' if provisional else ''
    ws.cell(2, COL, reg_a if not provisional else f'{tag}{reg_a}')
    ws.cell(7, COL, f'{tag}Defnydd misol: {txt(S["adult_month"])}')
    ws.cell(8, COL, f'{tag}{txt(S["adult_cum"])}')
    ws.cell(9, COL, f'{tag}{txt(S["adult_fy"])}')
    ws.cell(10, COL, f'{tag}Cofrestru: {reg_y}. Defnydd misol: {txt(S["youth_month"])}')

    if 'Nodiadau' in wb.sheetnames:
        del wb['Nodiadau']
    nt = wb.create_sheet('Nodiadau')
    nt.column_dimensions['A'].width = 120
    L = []
    if provisional:
        L.append('DROS DRO / PROVISIONAL — do not send. Missing: ' + ', '.join({
            'south_oldcohorts': 'the OldCohorts 2023_12 Pawb file for the SOUTHERN course (1 Dec)',
            'newapp_rows': 'the new-app per-learner hashed rows (tool held for review), so NO new-app minutes are in column J'}[g] for g in gaps))
    L += [
        'Tachwedd 2026 (November). Old app: snapshots 1 Nov → 1 Dec 2026. New app: 1-30 Nov 2026 (live from 4 Nov), from the QA copy of 1 Dec 03:30Z.',
        'Each learner gets ONE November figure = old-app November (higher of North and South) + new-app November. The 5/60/100-minute counts are counted on that figure.',
        'Old app per course = this snapshot minus last, floored at 0; then the higher of North and South. Learners with November minutes in both courses: '
        f'{both_courses}; summing instead of taking the higher would add {sum_minus_max:.1f} min.',
        'Youth (Iau) is reported on its own row and is NOT in the adult (Pawb) rows. Youth = the old youth group (OldCohorts 2024_06, ages 16-24) '
        '+ new-app learners who ticked "16 to 25". The new tick-box is 16-25; the old group was 16-24.',
        f'Because youth is now taken out of the adult rows, {len(youth_codes & old_pawb_pop)} people who are in old Pawb AND count as youth (old youth group, or ticked 16-25 in the new app) '
        'are no longer in the adult figures (before this month they were). The adult cumulative row is therefore not exactly comparable with October.',
        'A learner who joined the new app with a different email address counts as two learners (Kai, 30 Nov: accepted, not hunted).',
        'Cumulative (since Nov 2023) = old-app all-time + new-app minutes since its start. Financial year = old-app since 2 Apr 2026 + new-app since its start.',
        'Old-app reports are counted the way earlier months were (registered = everyone in the old Pawb files; averages include learners with 0 minutes).',
        f'Old-app learners missing from this month\'s files for their course (counted 0 for November): North {miss_n}, South {miss_s}, youth {miss_y}. '
        f'Learners whose running total went DOWN (counted 0): North {drop_n}, South {drop_s}, youth {drop_y}.',
        '',
        'FIGURES (adult / Pawb, youth excluded)',
        f'Registered: {reg_a}',
        f'Blended November: {txt(S["adult_month"])}; total {S["adult_month"]["total"]} min',
        f'  of which old app: {txt(S["adult_old"])}; total {S["adult_old"]["total"]} min',
        f'  of which new app: {txt(S["adult_new"])}; total {S["adult_new"]["total"]} min',
        f'Old-app share of blended minutes: {100 * S["adult_old"]["total"] / S["adult_month"]["total"]:.1f}%' if S['adult_month']['total'] else 'Old-app share: n/a',
        '',
        'FIGURES (youth / Iau)',
        f'Registered: {reg_y}',
        f'Blended November: {txt(S["youth_month"])}; total {S["youth_month"]["total"]} min',
        f'  of which old app: {txt(S["youth_old"])}; of which new app: {txt(S["youth_new"])}',
        '',
        f'Overlap (registered in the old-app Canolfan files AND the new app, by hashed email): adult {overlap_a}, youth {overlap_y}' if new_info else 'Overlap: not measured (no new-app rows)',
    ]
    if not new_info and a.newapp_summary:
        v = dict(pd.read_csv(a.newapp_summary, dtype=str).values)
        L += ['', f"NEW APP, NOT BLENDED (aggregates from tools/cohort-usage/report.mjs, {v['window_from']} to {v['window_to']}, copy {v['copy_as_of']}; these cannot be added to the counts above):",
              f"  all new-app learners (staff + test removed): {v['all_registered']} registered, {v['all_played']} played, {v['all_minutes']} min",
              f"  ticked 16-25: {v['ticked_registered']} registered, {v['ticked_played']} played, {v['ticked_minutes']} min",
              f"  not ticked: {v['unticked_registered']} registered, {v['unticked_played']} played, {v['unticked_minutes']} min"]
    if new_info:
        L.append('New-app rows: ' + ', '.join(f'{k} {v}' for k, v in new_info.items()))
    for i, line in enumerate(L, 1):
        nt.cell(i, 1, line)

    if 'Uchafbwyntiau' in wb.sheetnames:
        del wb['Uchafbwyntiau']
    ht = wb.create_sheet('Uchafbwyntiau', 1)
    ht.column_dimensions['A'].width = 140
    ht.cell(1, 1, 'Uchafbwyntiau / Highlights — Tachwedd 2026 (anonymised: no names or emails)')
    for i, line in enumerate(H, 3):
        ht.cell(i, 1, '• ' + line)

    out_dir = Path(a.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f'2026-27_Taenlen_Fonito_SSiW_{SNAP_DATE.replace(".", "_")}{"_DROS-DRO" if provisional else ""}.xlsx'
    wb.save(out)

    # Snapshots for next month's run (only when complete): per-group max, Kai's reports_raw convention.
    if not gaps or gaps == ['newapp_rows']:
        if 'south_oldcohorts' not in gaps:
            snap = pd.concat([now['north'], now['south']], axis=1).max(axis=1)
            pd.DataFrame({'Group': '', 'Learner': '', 'Email': snap.index, 'App Mins': snap.values}).to_csv(
                HERE / 'reports_raw' / f'report-pawb-{SNAP_DATE}.csv', index=False)
            pd.DataFrame({'Group': '', 'Learner': '', 'Email': now['youth'].index, 'App Mins': now['youth'].values}).to_csv(
                HERE / 'reports_raw' / f'report-iau-{SNAP_DATE}.csv', index=False)

    print('HIGHLIGHTS'); [print('- ' + h) for h in H]
    print(f'wrote {out}{"  (PROVISIONAL: missing " + ", ".join(gaps) + ")" if gaps else ""}')
    for k, v in S.items():
        print(f'{k:12s} {v}')
    print('registered adult', reg_a, 'youth', reg_y, 'overlap adult', overlap_a, 'youth', overlap_y, new_info)
    print('both courses', both_courses, 'sum-minus-max', round(sum_minus_max, 1), 'missing N/S/Y', miss_n, miss_s, miss_y, 'drops', drop_n, drop_s, drop_y)


if __name__ == '__main__':
    main()
