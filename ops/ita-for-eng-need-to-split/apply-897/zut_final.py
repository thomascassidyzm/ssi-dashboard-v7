#!/usr/bin/env python3
"""cs #897: ZUT on the FINAL live state — every applied English vs every live seed/LEGO/phrase (case/punct-blind, '?' kept).
  python3 zut_final.py <seeds.json>"""
import json, re, sys, os
norm = lambda s: re.sub(r'\s+', ' ', re.sub(r'[.,!;:"]+', ' ', (s or '').lower().replace('’', "'"))).strip()
idx = {}
for s in json.load(open(sys.argv[1]))['seeds']:
    idx.setdefault(norm(s['known_text']), set()).add((norm(s['target_text']), 'seed%d' % s['seed_number']))
    for l in s['legos']:
        idx.setdefault(norm(l['known_text']), set()).add((norm(l['target_text']), l['lego_id']))
        for p in l['basket_phrases']:
            idx.setdefault(norm(p['known_text']), set()).add((norm(p['target_text']), p['id'].split(':')[-1]))
n = 0
for r in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'results.json')))['rows']:
    if r['kind'] == 'intro': continue
    ts = idx.get(norm(r['after']), set())
    if len({t for t, _ in ts}) > 1:
        n += 1; print('CLASH', r['id'], r['after'], sorted(ts))
print('clashes', n)
