#!/usr/bin/env python3
"""cs #308·AO — readback of one course against plan.json from a FRESH seeds dump (GET :3470/api/production/<c>/seeds; no DB):
every new LEGO exists, is new, has known/target1/target2/presentation clips; every planned row exists with the planned text and
all three clips; every delete/replaced row is gone. argv: <course> <dump.json>"""
import json, sys
c = sys.argv[1]; P = json.load(open('plan.json'))['courses'][c]; d = json.load(open(sys.argv[2]))
L, R = {}, {}
for s in d['seeds']:
    for l in s['legos']:
        L[l['lego_id']] = l
        for p in l['basket_phrases']: R[p['id'].split(':')[1]] = p
bad = []; ok = 0
full = lambda o, slots=('known', 'target1', 'target2'): [s for s in slots if not o.get(s + '_audio_id')]
def row(i, k, t):
    global ok
    p = R.get(i)
    if not p: bad.append(f'{i} MISSING'); return
    if (p['known_text'], p['target_text']) != (k, t): bad.append(f'{i} TEXT {p["known_text"]!r}|{p["target_text"]!r}'); return
    m = full(p)
    if m: bad.append(f'{i} SILENT {m}'); return
    ok += 1
for nl in P['new_legos']:
    lid = f"S{nl['seed']:04d}L{nl['idx']:02d}"; l = L.get(lid)
    if not l or l['target_text'] != nl['target'] or not l['is_new']: bad.append(f'{lid} LEGO missing/wrong'); continue
    m = full(l, ('known', 'target1', 'target2', 'presentation'))
    if m: bad.append(f'{lid} LEGO SILENT {m}')
    else: ok += 1
    for r in nl['rows']:
        row(lid + r['id'], r['known'], r['target'])
        if r.get('replaces') and r['replaces'] in R: bad.append(f"{r['replaces']} NOT DELETED")
for r in P['new_rows']: row(r['lego'] + r['id'], r['known'], r['target'])
for e in P['edits']: row(e['id'], *e['to'])
gone = 0
for g in P['deletes']:
    for i in g['ids']:
        if i in R: bad.append(f'{i} NOT DELETED')
        else: gone += 1
print(c, 'readback ok', ok, 'deleted', gone, 'problems', len(bad)); [print('  ', b) for b in bad]
