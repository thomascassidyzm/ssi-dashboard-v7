#!/usr/bin/env python3
"""cs #308·AO — basket floors (3 BUILD + 5 USE, new LEGOs, seed >= 4) after the apply, for every basket plan.json touched,
from a fresh seeds dump (JSON file; no DB). argv: <course> <dump.json>"""
import json, sys
c = sys.argv[1]; P = json.load(open('plan.json'))['courses'][c]; d = json.load(open(sys.argv[2]))
ids = [i for g in P['deletes'] for i in g['ids']] + [e['id'] for e in P['edits']] + [r['lego'] + r['id'] for r in P['new_rows']]
ids += [f"S{n['seed']:04d}L{n['idx']:02d}" for n in P['new_legos']] + [r['replaces'] for n in P['new_legos'] for r in n['rows'] if r.get('replaces')]
touched = {i[:8] for i in ids}
for s in d['seeds']:
    for l in s['legos']:
        if l['lego_id'] in touched:
            b = sum(p['phrase_role'] == 'build' for p in l['basket_phrases']); u = sum(p['phrase_role'] == 'use' for p in l['basket_phrases'])
            if l['is_new'] and s['seed_number'] >= 4 and (b < 3 or u < 5): print(c, l['lego_id'], f'B{b} U{u}')
print(c, 'baskets touched', len(touched))
