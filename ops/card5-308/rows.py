#!/usr/bin/env python3
"""cs #308·AO — for every row carrying a form (regex), print its basket context from a seeds dump (JSON file, no DB):
basket LEGO, BUILD/USE counts vs floor (S4+: 3 BUILD + 5 USE), whether the form is taught by the row's seed (taught.py).
argv: <dump.json> <regex> <form-token>"""
import json, re, sys
exec(open(__file__.replace('rows.py', 'taught.py')).read().split("if __name__")[0])
d = json.load(open(sys.argv[1])); rx = re.compile(r"(?<![\w-])(" + sys.argv[2] + r")(?![\w-])", re.I); form = sys.argv[3]
cache = {}
for s in d['seeds']:
    for l in s.get('legos', []):
        ps = l.get('basket_phrases', [])
        hits = [p for p in ps if rx.search(p['target_text'] or '') and p['phrase_role'] != 'component']
        if not hits: continue
        n = s['seed_number']
        if n not in cache: cache[n] = taught(d, n)
        nb = sum(p['phrase_role'] == 'build' for p in ps); nu = sum(p['phrase_role'] == 'use' for p in ps)
        print(f"{l['lego_id']} {'NEW' if l['is_new'] else 'old'} [{l['known_text']} | {l['target_text']}] B{nb} U{nu} taught({form})={form in cache[n]}")
        for p in hits: print(f"    {p['id'].split(':')[1]} {p['phrase_role']} | {p['known_text']} | {p['target_text']}")
