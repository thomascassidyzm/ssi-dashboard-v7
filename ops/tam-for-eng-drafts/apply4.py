#!/usr/bin/env python3
"""Pass 4 DRY RUN (cs #828): reads seeds-2026-12-15-pass3-after.json, applies edits4.py plus three mechanical
rules, writes seeds-2026-12-16-pass4-proposed.json + changes4.json, and re-runs the scan counts. Nothing is sent
anywhere. Families: A gaps (edits4), B tags (edits4), C எண்டு=that with no "that" in the English (rule),
D dialect (edits4), E syllable bookkeeping (rule), F infinitive "to" not in the seed (rule)."""
import json, re, copy, sys
from edits4 import EDITS4, HELD
from scan4 import tsyl, ewords
from clashes import clashes
KIN = {233, 234, 284, 316, 332, 462, 594}
SRC = json.load(open('seeds-2026-12-15-pass3-after.json')); d = copy.deepcopy(SRC); ch = []
words = lambda t: sorted(re.sub(r'[\s,.?!]+', ' ', t).split())
def log(n, fam, before, note):
    s = d[str(n)]; ch.append(dict(seed=n, fam=fam, en_before=before['en'], ta_before=before['ta'],
        legos_before=' · '.join(f'{l[0]}={l[1]}' for l in before['legos']), en=s['en'], ta=s['ta'],
        legos=' · '.join(f'{l[0]}={l[1]}' for l in s['legos']), note=note))
# hand edits (A, B, D)
for n, e in EDITS4.items():
    s = d[str(n)]; before = copy.deepcopy(s)
    L = [[t.strip(), g.strip(), str(tsyl(t.strip()))] for t, g in (x.split('=', 1) for x in e['legos'].split(' · '))]
    ta = ' '.join(l[0] for l in L)
    if not e.get('tamil_change'): assert words(ta) == words(s['ta']), (n, ta, s['ta'])
    if n in KIN: assert all(k in ta for k in ('தங்கச்சி',)) or n not in (284, 332), n
    for l in L: assert int(l[2]) <= 8 and '…' not in l[1] and not re.search(r'[()/]', l[1]), (n, l)
    s['legos'], s['ta'] = L, ta
    if 'en' in e: s['en'] = e['en']
    s['syl'] = tsyl(ta); log(n, e['fam'], before, e['note'])
def guarded(n, fam, before, note):  # keep a rule change only if it opens no ZUT clash the hand edits had not
    if set(clashes(d)) - BASE:
        d[str(n)] = before; return False
    log(n, fam, before, note); return True
BASE = set(clashes(d))
# C: எண்டு=that where the seed English has no "that"
QW = {'what', "what's", 'how', 'who', 'where', 'when', 'why', 'if', 'whether', 'which'}
C_HELD = []
for k in sorted(d, key=int):
    s = d[k]; L = s['legos']
    i = next((i for i, l in enumerate(L) if l[0] == 'எண்டு' and l[1] == 'that'), None)
    if i is None or 'that' in ewords(s['en']) or i + 1 >= len(L): continue
    before = copy.deepcopy(s); nx = L[i+1]
    if QW & set(ewords(s['en'])):   # embedded question: the quotative rides with the verb it closes into (pass-2 Q)
        if tsyl('எண்டு ' + nx[0]) <= 8:
            L[i:i+2] = [['எண்டு ' + nx[0], nx[1], str(tsyl('எண்டு ' + nx[0]))]]
            if guarded(int(k), 'C', before, 'C-Q: எண்டு rides with ' + nx[1]): continue
        C_HELD.append(int(k)); continue
    w = ewords(nx[1])[-1]
    if w not in ('think','thought','hope','sure','know','said','says'):
        w = next((x for x in ewords(s['en']) if x in ('know','knows')), w)
    m = None if w not in ('think','thought','hope','sure','know','knows','said','says') else re.search(r"\b" + re.escape(w) + r"\b", s['en'], re.I)
    if m:                             # declarative: the English gets its "that" (pass-2 move Q, second half)
        s['en'] = s['en'][:m.end()] + ' that' + s['en'][m.end():]
        if guarded(int(k), 'C', before, 'C-D: English gets "that" after "' + w + '"'): continue
    C_HELD.append(int(k))
# E: stated syllables match the builder's counter (cs #969); F: "to X" gloss where the seed says bare X
for k in sorted(d, key=int):
    s = d[k]; before = copy.deepcopy(s); fams = []
    for l in s['legos']:
        if l[1].startswith('to ') and 'to' not in ewords(s['en']) and int(k) not in EDITS4:
            l[1] = l[1][3:]; fams.append('F')
    if fams and set(clashes(d)) - BASE: d[k] = s = copy.deepcopy(before); fams = []
    for l in s['legos']:
        if str(tsyl(l[0])) != str(l[2]): l[2] = str(tsyl(l[0])); fams.append('E')
    if s.get('syl') != tsyl(s['ta']): s['syl'] = tsyl(s['ta']); fams.append('E')
    if fams: log(int(k), '+'.join(sorted(set(fams))), before, 'E: syllable count restated / F: bare verb as the seed says it')
json.dump(d, open('seeds-2026-12-16-pass4-proposed.json', 'w'), ensure_ascii=False, indent=1)
json.dump(ch, open('changes4.json', 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print('changes', len(ch), Counter(c['fam'] for c in ch)); print('C held', C_HELD); print('L35 held', sorted(HELD))
gaps = [(s['n'], l[1]) for s in d.values() for l in s['legos'] if '…' in l[1]]
print('gaps left', len(gaps), sorted({g[0] for g in gaps}))
c0, c1 = clashes(SRC), clashes(d)
print('ZUT clashes', len(c0), '->', len(c1)); [print('  NEW', g, v) for g, v in c1.items() if g not in c0]
[print('  CHANGED', g, c0[g], '->', v) for g, v in c1.items() if g in c0 and v != c0[g]]
