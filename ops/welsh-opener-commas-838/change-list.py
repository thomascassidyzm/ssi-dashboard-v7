#!/usr/bin/env python3
"""cs #838: render the published change list from the two plan files + Popty's phrase-proof (# numbers).
   python3 ops/welsh-opener-commas-838/change-list.py > <out.md>   (reads http://localhost:3470, read-only)"""
import json, os, urllib.request
D = os.path.dirname(os.path.abspath(__file__))
def proof(c):
    with urllib.request.urlopen(f'http://localhost:3470/api/production/{c}/phrase-proof', timeout=300) as r:
        return {p['id']: p['n'] for p in json.load(r)['phrases']}
print("""# Welsh v2: comma after openers (the change list)

Status: **applied 2 Dec 2026, 22:21–22:40 UK**, through Popty's edit door in batches of up to 25 edits, with an undo file for each batch. Checked afterwards: North 603 rows and South 754 rows (seed sentences included) all hold their new text, and every clip linked before (1,520 North, 1,516 South) is still linked to the same row. Every row keeps its current clips: each clip is relabelled first, then the row is updated with its own clip ids. A clip that belongs to a legacy course keeps its old label and is linked again. Dry runs covering every kind of change unlinked nothing.

## Rulings built in
1. **Aran (2026-12-02):** comma after a standalone opener, Welsh and English. The unclear rows ("sdim ots achos / ond", "dim problem achos / er / hyd yn hyn", South "wrth gwrs y …") get no comma.
2. **Aran:** North seed sentences 1189 and 1272 take the English comma ("yes, that's …"), with North phrases S1189L01B01 and S1272L03U01. South seed 1189 shares North seed 1189's English clip, so it follows.
3. **Aran:** comma after "yn anffodus" / "unfortunately". "beth bynnag" and "ta beth" take it only where they mean "anyway", not "whatever …". "felly" is unchanged.
4. **Aran:** South S1429L01U07 (#9432) gets the comma. S1528L01U07 (#11719) stays as it is.
5. **Deborah (capitals, her call):** the English of 9 North rows starts lower case. #2090, #2238, #2244, #2250, #2340, #2482, #2505, #2510 and #2511 are folded into the same edit as any comma on the row.
6. **Deborah:** a comma after the either/or opener in #2505 and #2511 ("anodd neu hawdd," / "difficult or easy,"), merged with their capital fix.
""")
for c, name in [('cym_nv2_for_eng', 'North'), ('cym_sv2_for_eng', 'South')]:
    d = json.load(open(f'{D}/{c}.plan.json')); pr = proof(c); ch = d['chg']
    ph = [x for x in ch if x['kind'] == 'phrase']; sd = [x for x in ch if x['kind'] == 'seed']
    print(f"\n## {name} ({c}): {len(ph)} phrases + {len(sd)} seed sentence(s). Welsh {sum(1 for x in ch if x['newTarget'])}, English {sum(1 for x in ch if x['newKnown'])}\n")
    print("| # | id | Welsh | English |\n|---|---|---|---|")
    ch.sort(key=lambda x: (x['kind'] != 'seed', pr.get(str(x['id']).split(':')[-1], 10**9), str(x['id'])))
    b = lambda t, on: ('**' + t + '**' if on else t).replace('|', '/')
    for x in ch:
        pid = str(x['id']).split(':')[-1]
        print(f"| {pr.get(pid, '')} | {pid} | {b(x['newTarget'] or x['target'], x['newTarget'])} | {b(x['newKnown'] or x['known'], x['newKnown'])} |")
print("\nBold means that side changes. # is the phrase number on the proof page; a blank # means the phrase isn't on the proof page (or the row is a seed).")
