#!/usr/bin/env python3
"""item10 (cs #742·AI): READ-ONLY. Fills plan.py's component cache ($CS_SCRATCH/components/<course>/<seed>.json) for
EVERY seed of a dump, one sequential GET per seed to Popty's /api/production/<course>/seed/S####/baskets, so new rows can
be tiled offline against the vocabulary the validator uses (LEGO targets + M-LEGO component targets) instead of guessing.
Run it inside tools/dbslot.sh. usage: python3 -I fetch_components.py <course> <dump.json>"""
import json, os, sys, time, urllib.request
course, dumpf = sys.argv[1], sys.argv[2]
cache = os.path.join(os.environ['CS_SCRATCH'], 'components', course)
os.makedirs(cache, exist_ok=True)
n = 0
for s in json.load(open(dumpf))['seeds']:
    f = os.path.join(cache, f"{s['n']}.json")
    if os.path.exists(f):
        continue
    d = json.load(urllib.request.urlopen(f"http://localhost:3470/api/production/{course}/seed/S{s['n']:04d}/baskets", timeout=60))
    json.dump({k: v.get('components') for k, v in (d.get('baskets') or {}).items()}, open(f, 'w'), ensure_ascii=False)
    n += 1
    time.sleep(0.25)
print(course, 'fetched', n, 'seeds')
