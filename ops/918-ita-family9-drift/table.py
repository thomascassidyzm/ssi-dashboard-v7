#!/usr/bin/env python3
# cs #921: the per-item table Kai reads, from decisions.py + plan.json (+ renders.jsonl / readback.json when present).
import json, os
import decisions as D
HERE = os.path.dirname(os.path.abspath(__file__))
plan = json.load(open(os.path.join(HERE, 'plan.json')))
rj = os.path.join(HERE, 'renders.jsonl'); spent = 0; lib = 0; made = 0
if os.path.exists(rj):
    for l in open(rj):
        r = json.loads(l)
        if r.get('ok'): spent += r.get('charsSpent') or 0; lib += r.get('source') == 'library'; made += r.get('source') != 'library'
rb = json.load(open(os.path.join(HERE, 'readback.json'))) if os.path.exists(os.path.join(HERE, 'readback.json')) else None
name = {'A': 'Seed changed to match the LEGO', 'B': 'LEGO changed back to the seed', 'C': 'Both re-cut', 'P': 'Breakdown pieces fixed',
        'HOLD': 'Held', 'LEAVE': 'Left as it is'}
flag = {'T1': 'default used: fewer rows changed, no Italian re-record', 'T2': 'default used: a fix would need a word the seed does not say',
        'T3': 'default used: Italian uncertain, not guessed'}
cnt = {}
for v in D.ITEMS.values(): cnt[v[0]] = cnt.get(v[0], 0) + 1
out = ['# ita_for_eng family 9: seed and LEGO put back in step (cs #921)', '',
       f"2 Dec 2026. Kai YES 12:46Z. 71 items: the 68 held by #474, plus 3 breakdown pieces from #892. Seed 130's typo is fixed.", '',
       f"**Changed: {cnt.get('A',0)+cnt.get('B',0)+cnt.get('C',0)+cnt.get('P',0)}. Held: {cnt.get('HOLD',0)}. Left as they are: {cnt.get('LEAVE',0)}.** "
       f"{len(D.SEED)} seed sentences re-worded in English, {len(D.PHRASE)+len(D.SEEDROW)} practice rows re-worded in English, "
       f"{len(D.DELETE)} rows deleted (twins and wrong breakdown pieces), 4 LEGOs re-glossed, 3 breakdowns made whole. No Italian was re-recorded.", '']
if os.path.exists(rj): out += [f"Audio: {spent} characters of English ({made} new clips, {lib} from the library)." + (f" Read-back: {rb['rows']} rows, {rb['silent']} silent slots, {rb['mismatch']} text mismatches." if rb else ''), '']
out += ['Voice: every English clip is in the course\'s own English voice. Six texts already existed only as older Sonia (Azure) or other-course clips; those were re-recorded in the course voice under Kai\'s family-9 YES, never linked.', '',
        'Seed approval: these edits changed no seed\'s approval. 16 of the 44 edited seeds were approved before and still are; the other 28 were already unapproved before this job (374 of the course\'s 668 seeds are) and were left that way.', '']
out += ['Which side moved: in 9 seeds the basket held two rows with the seed\'s Italian, one in the LEGO\'s English and one in the old seed English. '
        'That is the drift Kai described: the LEGO and its phrases were fixed and the seed sentence was left behind.', '']
for v, title in (('A', 'Seed changed to match the LEGO'), ('B', 'LEGO changed back to the seed'), ('C', 'Both re-cut'), ('P', 'Breakdown pieces fixed (part B)'), ('HOLD', 'Held'), ('LEAVE', 'Left as they are')):
    rows = [(k, x) for k, x in D.ITEMS.items() if x[0] == v]
    if not rows: continue
    out += [f'## {title} ({len(rows)})', '', '| LEGO | What and why |', '|---|---|']
    for k, x in sorted(rows):
        out.append(f"| {k} | {x[2]}{' *(' + flag[x[1]] + ')*' if x[1] else ''} |")
    out.append('')
out += ['## Every row changed', '', '| Row | Was | Now |', '|---|---|---|']
for r in plan['rows']:
    out.append(f"| {r['id']} ({r['kind']}) | {r['old'].replace('|', '/')} | {r['new'].replace('|', '/')}{' — ' + r['why'] if r.get('why') else ''} |")
out += ['', 'Undo: the four edit-batch-apply files in ops/918-ita-family9-drift/ on Popty main each carry the undo to post back.']
open(os.path.join(HERE, 'table.md'), 'w').write('\n'.join(out) + '\n'); print(len(out), 'lines')
