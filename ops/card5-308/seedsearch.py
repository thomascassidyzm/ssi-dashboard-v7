#!/usr/bin/env python3
"""cs #308·AO — for every row plan.json deletes or rewords (K15 path), list the seed sentences (target side, exact form, whole
word) that carry the untaught form at or before the row's seed. Reads seeds dumps (JSON files), no DB. Any hit = HOLD.
argv: <dump-dir>"""
import json, re, sys
plan = json.load(open(__file__.replace('seedsearch.py', 'plan.json')))
FORMS = {'todos los días': r'todos los d[ií]as', 'intentarlo': r'intentarlo', 'mucha': r'mucha', 'guardarlo': r'guardarlo',
         'pienso': r'pienso', 'piensas': r'piensas', 'savait': r'savait', 'compris': r'compris'}
out = []
for c, P in plan['courses'].items():
    d = json.load(open(f"{sys.argv[1]}/{c}.before.json"))
    rows = [(g['word'], i, 'delete') for g in P['deletes'] for i in g['ids']] + [(e['word'], e['id'], 'reword') for e in P['edits']]
    for w, i, kind in rows:
        if w not in FORMS: continue
        n = int(i[1:5]); rx = re.compile(r'(?<![\w-])' + FORMS[w] + r'(?![\w-])', re.I)
        hits = [s['seed_number'] for s in d['seeds'] if s['seed_number'] <= n and rx.search(s['target_text'] or '')]
        allhits = [s['seed_number'] for s in d['seeds'] if rx.search(s['target_text'] or '')]
        out.append({'course': c, 'word': w, 'row': i, 'kind': kind, 'seed_hits_at_or_before': hits, 'seed_hits_anywhere': allhits, 'verdict': 'HOLD' if hits else 'CONFIRMED none'})
json.dump(out, open('seedsearch.json', 'w'), ensure_ascii=False, indent=1)
import collections
s = collections.defaultdict(lambda: collections.Counter())
for o in out: s[(o['course'], o['word'], tuple(o['seed_hits_anywhere']))][o['kind'] + ':' + o['verdict']] += 1
for k, v in s.items(): print(k[0], k[1], 'seeds carrying it anywhere:', list(k[2]) or 'none', dict(v))
