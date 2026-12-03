#!/usr/bin/env python3
"""cs #201·AO — diff every family 1-4 op's `expect` (#954 plan, read 2 Dec 13:14Z) against a fresh live dump.
argv: <plan.json> <live.json> <out.json>. An item applies only if ALL its ops' expects still match (items are units)."""
import json, sys
from load_live import load
plan = json.load(open(sys.argv[1])); S, L, P = load(sys.argv[2])
out = {'apply': [], 'held_drift': []}
for fam in ['1', '2', '3', '4']:
    for it in plan['families'][fam]:
        bad = []
        for o in it['ops']:
            e = o.get('expect')
            if not e: 
                if o['op'] == 'lego.insert' and o['lego'] in L: bad.append(f"{o['lego']} already exists")
                if o['op'] == 'phrase.insert' and any(pid.startswith(o['lego']) and p[2]['known_text']==o['known'] and p[2]['target_text']==o['target'] for pid,p in P.items()): bad.append('insert exists')
                continue
            if 'row' in o:
                r = P.get(o['row'])
                if not r: bad.append(f"{o['row']} gone"); continue
                _, l, p = r
                got = {'known': p['known_text'], 'target': p['target_text'], 'role': p['phrase_role'], 'lego': l['lego_id']}
            else:
                r = L.get(o['lego'])
                if not r: bad.append(f"{o['lego']} gone"); continue
                l = r[1]; got = {'known': l['known_text'], 'target': l['target_text'], 'is_new': l['is_new']}
            diff = {k: [v, got.get(k)] for k, v in e.items() if got.get(k) != v}
            if diff: bad.append(f"{o.get('row') or o.get('lego')} {diff}")
        (out['held_drift'] if bad else out['apply']).append({'family': fam, 'id': it['id'], **({'drift': bad} if bad else {})})
json.dump(out, open(sys.argv[3], 'w'), ensure_ascii=False, indent=1)
print('apply', len(out['apply']), 'held', len(out['held_drift']))
for h in out['held_drift']: print(json.dumps(h, ensure_ascii=False))
