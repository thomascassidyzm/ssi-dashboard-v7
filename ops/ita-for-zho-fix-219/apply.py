#!/usr/bin/env python3
"""cs #219 — push one family's resolved ops through Popty's edit door, in chunks of <=100 ops.

  apply.py <family-number> [--apply]
Without --apply every chunk is a DRY RUN (the door's default). With --apply each chunk is dry-run first, then
applied; the door's full answer (with undo_ops) is saved to undo/f<N>-<chunk>.json. A text edit and the audio.link
ops that follow it on the same row always travel in one chunk. Stops at the first refusal. Load gate: waits while the
1-minute load is over 12. Calls go through the committed tools/agent-admin/call.cjs (Kai key, kai_go)."""
import json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
AGENT = 'kai-219-ita-for-zho-apply'
n = sys.argv[1]
apply = '--apply' in sys.argv
ops = json.load(open(os.path.join(HERE, f'f{n}-ops.resolved.json')))

groups = []
for o in ops:
    tgt = o.get('phrase_id') or o.get('lego_id') or o.get('seed_number')
    if o['op'] == 'audio.link' and groups and groups[-1][-1].get('_t') == tgt:
        o = dict(o, _t=tgt); groups[-1].append(o)
    else:
        groups.append([dict(o, _t=tgt)])
chunks, cur = [], []
for g in groups:
    if len(cur) + len(g) > int(os.environ.get("CHUNK", "100")):
        chunks.append(cur); cur = []
    cur += g
if cur: chunks.append(cur)


def call(body):
    while os.getloadavg()[0] > 12:
        print('load gate: waiting', os.getloadavg()[0], flush=True); time.sleep(60)
    path = os.path.join(os.environ.get('CS_SCRATCH', '/tmp'), f'body-f{n}.json')
    json.dump(body, open(path, 'w'), ensure_ascii=False)
    out = subprocess.run(['node', os.path.join(REPO, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', AGENT,
                          'POST', '/api/production/ita_for_zho/edit-batch', '--body-file', path], capture_output=True, text=True)
    try:
        return json.loads(out.stdout)
    except Exception:
        return {'ok': False, 'raw': out.stdout[-2000:], 'stderr': out.stderr[-2000:]}


os.makedirs(os.path.join(HERE, 'undo'), exist_ok=True)
for i, ch in enumerate(chunks, 1):
    clean = [{k: v for k, v in o.items() if k != '_t'} for o in ch]
    r = call({'ops': clean})
    if not r.get('ok'):
        print(f'f{n} chunk {i}/{len(chunks)} DRY RUN REFUSED:', json.dumps(r, ensure_ascii=False)[:3000]); sys.exit(1)
    changed = sum(1 for x in r.get('results', []) if x.get('changed'))
    print(f'f{n} chunk {i}/{len(chunks)}: dry run ok, {len(clean)} ops, {changed} changed', flush=True)
    if not apply: continue
    r = call({'ops': clean, 'apply': True})
    json.dump(r, open(os.path.join(HERE, 'undo', f'f{n}-{i:02d}.json'), 'w'), ensure_ascii=False, indent=1)
    if not r.get('ok') or not r.get('applied'):
        print(f'f{n} chunk {i} APPLY REFUSED:', json.dumps(r, ensure_ascii=False)[:3000]); sys.exit(1)
    print(f'f{n} chunk {i}: APPLIED event {r.get("event_id")}', flush=True)
