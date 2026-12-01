#!/usr/bin/env python3
"""cs #219 — check the live course (a Popty /seeds dump, argv[1]) against the resolved op files. Reads files only."""
import json, re, sys, os, collections
HERE = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(sys.argv[1]))
S = {s['seed_number']: s for s in d['seeds']}
L = {l['lego_id']: l for s in d['seeds'] for l in s['legos']}
P = {p['id']: p for l in L.values() for p in l['basket_phrases']}
bad = []
for n in range(1, 6):
    for o in json.load(open(os.path.join(HERE, f'f{n}-ops.resolved.json'))):
        op = o['op']
        if op == 'phrase.delete' and o['phrase_id'] in P: bad.append((n, 'still there', o['phrase_id']))
        if op == 'phrase.insert':
            r = P.get(o['row']['id'])
            if not r or r['target_text'] != o['row']['target_text']: bad.append((n, 'insert missing', o['row']['id']))
        if op in ('phrase.update', 'lego.update', 'seed.update'):
            row = P.get(o.get('phrase_id')) if op == 'phrase.update' else (L.get(o.get('lego_id')) if op == 'lego.update' else S[o['seed_number']])
            for k, v in o['set'].items():
                if k in ('known_text', 'target_text') and (row or {}).get(k) != v: bad.append((n, f'{k} not set', o.get('phrase_id') or o.get('lego_id') or o.get('seed_number')))
        if op == 'audio.link':
            row = P.get(o.get('phrase_id')) if o['target'] == 'phrase' else (L.get(o.get('lego_id')) if o['target'] == 'lego' else S[o['seed_number']])
            if (row or {}).get(f"{o['slot']}_audio_id") != o['audio_id']: bad.append((n, f"{o['slot']} link differs", o.get('phrase_id') or o.get('lego_id') or o.get('seed_number'), (row or {}).get(f"{o['slot']}_audio_id")))
silent = [(i, sl) for i, p in P.items() if p['phrase_role'] != 'component' for sl in ('known', 'target1', 'target2') if not p.get(f'{sl}_audio_id')]
silent += [(l['lego_id'], sl) for l in L.values() if l['is_new'] for sl in ('known', 'target1', 'target2') if not l.get(f'{sl}_audio_id')]
silent += [(f'seed {n}', sl) for n, s in S.items() if s['legos'] for sl in ('known', 'target1', 'target2') if not s.get(f'{sl}_audio_id')]
# ZUT for 我想: LEGOs whose known is exactly 我想, and rows whose known contains 我想 (not 我想要 / 我想知道 = mi chiedo)
zl = [(l['lego_id'], l['target_text']) for l in L.values() if l['known_text'] == '我想']
zr = collections.Counter()
ex = []
for i, p in P.items():
    k = p['known_text']
    if '我想' in k and not L[i.split(':')[1][:8]]['is_new'] is None:
        t = p['target_text'].lower()
        cls = 'voglio' if re.search(r'\bvogli', t) else ('mi chiedo (我想知道)' if 'mi chiedo' in t else ('volevo' if 'volev' in t else 'OTHER'))
        zr[cls] += 1
        if cls == 'OTHER': ex.append((i.split(':')[1], k, p['target_text']))
out = {'mismatches': bad, 'silent_slots': silent, 'zut_lego_我想': zl, 'zut_rows_with_我想': dict(zr), 'zut_other_rows': ex,
       'counts': {'seeds_with_legos': sum(1 for s in S.values() if s['legos']), 'legos': len(L), 'phrases': len(P)}}
json.dump(out, open(os.path.join(HERE, 'verify-after.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps({k: (v if k not in ('zut_other_rows', 'silent_slots', 'mismatches') else (len(v), v[:12])) for k, v in out.items()}, ensure_ascii=False, indent=0))
