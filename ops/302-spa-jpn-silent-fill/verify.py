#!/usr/bin/env python3
"""cs #302·AO — read-back: every linked slot (link-plan + renders) holds its new audio id in a live seeds dump. argv: <dump.json>."""
import json, sys
d = json.load(open(sys.argv[1])); X = {}
for s in d['seeds']:
    for l in s['legos']:
        X[l['lego_id']] = l
        for p in l['basket_phrases']: X[p['id'].split(':', 1)[1]] = p
want = [(x['slot'], x['role'], x['clip']) for x in json.load(open('slots.json')) if x['action'] == 'LINK']
want += [(r['slot'], r['role'], r['res']['audioId']) for r in map(json.loads, open('renders-real.jsonl'))]
bad = [(s, r, a, X.get(s, {}).get(r + '_audio_id')) for s, r, a in want if X.get(s, {}).get(r + '_audio_id') != a]
print(json.dumps({'checked': len(want), 'onNewId': len(want) - len(bad), 'bad': bad}))
