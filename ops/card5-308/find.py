#!/usr/bin/env python3
"""cs #308·AO — read a GET :3470/api/production/<course>/seeds dump (JSON file, no DB access) and, for one target
form (a regex on whole words), list: every seed sentence carrying it, every LEGO whose target carries it, every
practice row carrying it. argv: <dump.json> <regex>"""
import json, re, sys
d = json.load(open(sys.argv[1])); rx = re.compile(r"(?<![\w-])(" + sys.argv[2] + r")(?![\w-])", re.I)
for s in d['seeds']:
    if rx.search(s['target_text'] or ''): print('SEED', s['seed_number'], s['status'], '|', s['known_text'], '|', s['target_text'])
for s in d['seeds']:
    for l in s.get('legos', []):
        if rx.search(l['target_text'] or ''): print('LEGO', l['lego_id'], 'new' if l['is_new'] else 'old', l['type'], '|', l['known_text'], '|', l['target_text'])
for s in d['seeds']:
    for l in s.get('legos', []):
        for p in l.get('basket_phrases', []):
            if rx.search(p['target_text'] or ''):
                print('ROW', p['id'].split(':')[1], p['phrase_role'], '|', p['known_text'], '|', p['target_text'])
