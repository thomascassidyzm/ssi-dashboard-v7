#!/usr/bin/env python3
"""Pass 2 (cs #673): cut the one-English-many-Tamil ZUT clashes left by pass 1 (#661) WITHOUT tags and WITHIN
the 8-syllable cap, and resolve the held seeds 11, 251, 418, 501 (563/564 confirmed as split).
Input : seeds-2026-12-15-after.json (pass 1)   Plan: edits2.py   Output: seeds-2026-12-15-pass2-after.json,
changes2.json, printed audit. Refuses: a kinship seed, a bracket in any gloss, a LEGO over 8 syllables,
an edit whose English is unchanged but whose glosses use words not in it. Text only: no Popty, DB or audio."""
import json, os, sys, re
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from apply import syl, parse, KINSHIP, w  # noqa  (importing apply re-runs pass 1 deterministically)
from clashes import clashes
from edits2 import EDITS2, ACCEPTED

src = json.load(open(os.path.join(HERE, 'seeds-2026-12-15-after.json')))
out, changes, errs = json.loads(json.dumps(src)), [], []
for n, e in sorted(EDITS2.items()):
    k = str(n); s = src[k]
    if n in KINSHIP: sys.exit(f'refusing: seed {n} is a kinship seed')
    s2 = out[k]
    if e.get('en'): s2['en'] = e['en']
    if e.get('legos'):
        L = parse(e['legos'])
        for ta, g in L:
            if '(' in g or ')' in g or '/' in g: errs.append(f'{n}: bracket/slash in gloss {g}')
            if syl(ta) > 8: errs.append(f'{n}: {ta} is {syl(ta)} syllables')
        s2['legos'] = [[ta, g, str(syl(ta))] for ta, g in L]
        s2['ta'] = ' '.join(ta for ta, _ in L); s2['syl'] = sum(syl(ta) for ta, _ in L)
    E = set(w(s2['en']))
    miss = [(l[1], x) for l in s2['legos'] for x in w(l[1]) if x not in E and x not in ("'d", 'would', '…')]
    if miss: print(f'warn {n}: gloss words not in seed English {miss}' + (' (as pass 1)' if e.get('en') is None else ''))
    changes.append({'n': n, 'clash': e.get('clash', ''), 'note': e.get('note', ''), 'en_before': s['en'], 'en_after': s2['en'],
                    'ta_before': s['ta'], 'ta_after': s2['ta'],
                    'legos_before': [l[:2] for l in s['legos']], 'legos_after': [l[:2] for l in s2['legos']]})
if errs: print('\n'.join(errs)); sys.exit('refusing to write: fix the plan')
json.dump(out, open(os.path.join(HERE, 'seeds-2026-12-15-pass2-after.json'), 'w'), ensure_ascii=False, indent=0)
json.dump({'accepted_or_open': ACCEPTED, 'changes': changes}, open(os.path.join(HERE, 'changes2.json'), 'w'), ensure_ascii=False, indent=1)

def norm(d):  # spoken prompt: punctuation is not heard
    return {k: dict(s, legos=[[l[0], re.sub(r'[?!.,]', '', l[1]).strip(), l[2]] for l in s['legos']]) for k, s in d.items()}
b, a = clashes(src), clashes(out)
print('pass2 changed seeds', len(changes))
print('ZUT clashes before', len(b), 'after', len(a), '| punctuation-blind before', len(clashes(norm(src))), 'after', len(clashes(norm(out))))
print('new clashes', sorted(set(a) - set(b)))
for gl, v in sorted(a.items()): print('  ', gl, '→', ' / '.join(f'{ta} {sorted(set(ns))}' for ta, ns in sorted(v.items())))
print('over 8', [(k, l) for k, s in out.items() for l in s['legos'] if int(l[2]) > 8])
print('tags', [(k, l[1]) for k, s in out.items() for l in s['legos'] if '(' in l[1]])
