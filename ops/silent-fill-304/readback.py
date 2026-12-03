#!/usr/bin/env python3
"""READ-ONLY, files only (cs #304·AO). Why not ../silent-fill-694/readback.py: it reads that directory's slots/results only.
  readback.py <freshdumpdir>  → live/readback.json + per-course table
Every slot in live/slots.json vs a fresh dump (dump-course.py): filled (MATCH = the clip the route returned is there),
or still empty with its reason (held_job / refused code). Also the course-wide silent count on played rows (plan.py's
definition), card scope and outside it, AFTER."""
import json, sys, os, glob, collections
ND = sys.argv[1]; H = os.path.dirname(os.path.abspath(__file__)); SL = {'known': 'ka', 'target1': 't1', 'target2': 't2'}
S = json.load(open(f'{H}/live/slots.json')); got = {}
for f in sorted(glob.glob(f'{H}/results/*.jsonl')):
    if os.path.basename(f).startswith('probe-'): continue
    for l in open(f):
        r = json.loads(l); k = r.get('key') or r.get('relink')
        if not k: continue
        aid = (r.get('render') or {}).get('audioId') or r.get('audioId')
        ok = bool((r.get('link') or {}).get('ok'))
        if ok and aid: got[k] = aid
        elif k not in got: got.setdefault('_why_' + k, (r.get('render') or {}).get('code') or r.get('held') or 'link_failed')
now = {}
for c in {s['course'] for s in S}:
    for sd in json.load(open(f'{ND}/{c}.json'))['seeds']:
        for l in sd['legos']:
            for p in l['phrases']: now[p['id']] = (sd['n'], l, p)
out = []; t = collections.defaultdict(collections.Counter)
for s in S:
    k = f"{s['phraseId']}|{s['role']}"; e = now.get(s['phraseId']); clip = e and e[2].get(SL[s['role']])
    if e is None: why = 'ROW_GONE'
    elif clip: why = 'filled:MATCH' if got.get(k) == clip else ('filled:OTHER' if got.get(k) else 'filled:not-by-us')
    elif s['held_job']: why = 'held:' + '+'.join(s['held_job'])
    else: why = 'empty:' + str(got.get('_why_' + k, 'UNEXPLAINED'))
    out.append({**s, 'now_clip': clip, 'result': why}); t[s['course']][why] += 1
json.dump(out, open(f'{H}/live/readback.json', 'w'), ensure_ascii=False, indent=0)
for c in sorted(t): print(c, dict(t[c]))
for c in sorted(t):   # silent AFTER on played rows, course-wide (same definition as plan.py)
    sil = collections.Counter()
    for n, l, p in now.values():
        if not p['id'].startswith(c + ':'): continue
        if not (l['is_new'] and p['type'] in ('lego_debut', 'build', 'use')): continue
        for r in ('target1', 'target2', 'known'):
            if not p.get(SL[r]): sil[r + (' seeds<=300' if n <= 300 else ' seeds>300')] += 1
    print('SILENT AFTER', c, dict(sil))
