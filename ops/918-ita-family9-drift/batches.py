#!/usr/bin/env python3
# cs #921: split plan.json into per-seed-grouped batches of <= 90 ops (Popty caps a request at 100), text ops first
# then that seed's audio.link ops, so a seed's words and clips land in one transaction.
#   batches.py [--links]  -> batch-N.json bodies in $CS_SCRATCH/batches/ (dry run unless the body is edited to apply)
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); p = json.load(open(os.path.join(HERE, 'plan.json')))
with_links = '--links' in sys.argv
def seed_of(o):
    if 'seed_number' in o: return int(o['seed_number'])
    return int(re.search(r'S(\d{4})', o.get('phrase_id') or o.get('lego_id')).group(1))
by = {}
for o in p['ops'] + (p['links'] if with_links else []): by.setdefault(seed_of(o), []).append(o)
batches, cur = [], []
for s in sorted(by):
    if len(cur) + len(by[s]) > 90: batches.append(cur); cur = []
    cur += by[s]
if cur: batches.append(cur)
out = os.path.join(os.environ['CS_SCRATCH'], 'batches'); os.makedirs(out, exist_ok=True)
for f in os.listdir(out): os.remove(os.path.join(out, f))
for i, b in enumerate(batches, 1):
    json.dump({'ops': b, 'apply': False, 'reason': 'kai: ita_for_eng family 9 seed/LEGO drift (cs #921, Kai YES 2 Dec 12:46Z)'},
              open(os.path.join(out, f'batch-{i}.json'), 'w'), ensure_ascii=False)
    print(f'batch {i}: {len(b)} ops, seeds {seed_of(b[0])}-{seed_of(b[-1])}')
