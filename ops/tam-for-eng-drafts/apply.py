#!/usr/bin/env python3
"""Apply the read-only check's families A-H to the tam_for_eng Sri Lankan Tamil TEXT drafts.

Input : seeds-2026-12-14-before.json  (the 668 drafts, parsed from the 24 published batch pages B1-B23)
Plan  : edits.py  (hand edits per seed, with family + note)
Output: seeds-2026-12-15-after.json, changes.json, and a printed audit
        (ZUT clashes left, bracket tags left, LEGOs over 8 syllables, seed = join of LEGOs).
Text only. Nothing here touches Popty, the database or audio.
Kinship seeds (233,284,332,594,234,316,462) are never edited: that English call is open with Kai.
"""
import json, re, collections, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from edits import EDITS, GLOBAL_NOTES  # noqa

KINSHIP = {233, 284, 332, 594, 234, 316, 462}
V = 'அஆஇஈஉஊஎஏஐஒஓஔ'


def syl(t):
    n = 0
    for i, c in enumerate(t):
        if c in V:
            n += 1
        elif 'க' <= c <= 'ஹ' and (t[i + 1] if i + 1 < len(t) else '') != '்':
            n += 1
    return n


def parse(spec):
    out = []
    for part in spec.split(' · '):
        ta, g = part.split('=', 1)
        out.append([ta.strip(), g.strip()])
    return out


before = json.load(open(os.path.join(HERE, 'seeds-2026-12-14-before.json')))
after, changes = {}, []
for k, s in before.items():
    n = int(k)
    s2 = json.loads(json.dumps(s))
    e = EDITS.get(n)
    if e and n in KINSHIP:
        sys.exit(f'refusing: seed {n} is a kinship seed')
    if e and e.get('legos'):
        legos = []
        for ta, g in parse(e['legos']):
            # 8-syllable cap (hard): a grown clause that busts it gives its quotative back as its own LEGO.
            if syl(ta) > 8 and ta.endswith(' எண்டு') and syl(ta[:-6]) <= 8:
                legos += [[ta[:-6], re.sub(r'^that ', '', g)], ['எண்டு', 'that']]
            else:
                legos.append([ta, g])
        if any(syl(ta) > 8 for ta, _ in legos) and ' '.join(t for t, _ in legos).split() == s['ta'].split():
            # Growing per K42 would bust the 8-syllable cap and the Tamil is unchanged: keep the drafted
            # segmentation, drop the bracket tag (K23 fallback), and say so.
            legos = [[l[0], re.sub(r'\s*\([^)]*\)', '', l[1]).strip()] for l in s['legos']]
            e = dict(e, note=(e.get('note', '') + ' | CAP: growth blocked by the 8-syllable cap; drafted LEGOs kept, tag dropped (K23 fallback).').strip())
        s2['legos'] = [[ta, g, str(syl(ta))] for ta, g in legos]
        s2['ta'] = ' '.join(ta for ta, _ in legos)
        s2['syl'] = sum(syl(ta) for ta, _ in legos)
    if e:
        changes.append({'n': n, 'fam': e['fam'], 'note': e.get('note', ''), 'held': bool(e.get('held')),
                        'en': s['en'], 'before': s['ta'], 'after': s2['ta'],
                        'legos_before': [l[:2] for l in s['legos']], 'legos_after': [l[:2] for l in s2['legos']]})
    after[k] = s2

json.dump(after, open(os.path.join(HERE, 'seeds-2026-12-15-after.json'), 'w'), ensure_ascii=False, indent=0)
json.dump({'notes': GLOBAL_NOTES, 'changes': changes}, open(os.path.join(HERE, 'changes.json'), 'w'), ensure_ascii=False, indent=1)

# ---- audit ----
def w(x):
    x = x.lower().replace('’', "'")
    x = re.sub(r"n't", ' not', x); x = re.sub(r"'(s|d|re|ll|ve|m)\b", r" '\1", x)
    return re.findall(r"[a-z']+", x)

g = collections.defaultdict(set); tags = []; over = []; offgloss = []
for k, s in after.items():
    E = set(w(s['en']))
    for ta, gl, sy in s['legos']:
        g[gl.strip().lower()].add(ta)
        if '(' in gl: tags.append((k, gl))
        if int(sy) > 8: over.append((k, ta, sy))
        miss = [x for x in w(gl) if x not in E]
        if miss and int(k) not in KINSHIP: offgloss.append((k, gl, ta, miss))
cl = {k: v for k, v in g.items() if len(v) > 1}
print('changed seeds', sum(1 for c in changes if not c['held']), 'held', sum(1 for c in changes if c['held']))
print('tags left', len(tags), tags[:20])
print('over 8 syl', over)
print('ZUT clashes', len(cl))
for k, v in sorted(cl.items()): print('  ', k, '→', ' / '.join(sorted(v)))
print('gloss words not in seed English', len(offgloss))
if '-v' in sys.argv:
    for o in offgloss: print('  ', o)
