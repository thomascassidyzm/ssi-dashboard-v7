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

def unit_of(o):
    """Ops of one LEGO (its update, deletes, inserts, links) travel together: the DB refuses a LEGO left with no
    practice phrase (DEBUT_WITHOUT_PRACTICE), so an echo insert must commit with the deletes it replaces."""
    k = o.get('lego_id') or o.get('phrase_id') or (o.get('row') or {}).get('id')
    if k: return str(k).split(':')[-1][:8]
    return f"seed{o.get('seed_number')}"


FROM_OP = int(os.environ.get('FROM_OP', '0'))   # resume: skip ops already applied
ops = ops[FROM_OP:]
groups = []
for o in ops:
    u = unit_of(o)
    if groups and groups[-1][0]['_t'] == u:
        groups[-1].append(dict(o, _t=u))
    else:
        groups.append([dict(o, _t=u)])
# DEBUT_WITHOUT_PRACTICE is checked when the LEGO row changes, so a LEGO's new practice rows are inserted FIRST.
groups = [[o for o in g if o['op'] == 'phrase.insert'] + [o for o in g if o['op'] != 'phrase.insert'] for g in groups]
chunks, cur = [], []
for g in groups:
    if len(cur) + len(g) > int(os.environ.get("CHUNK", "100")):
        chunks.append(cur); cur = []
    cur += g
if cur: chunks.append(cur)


def call(body):
    for attempt in range(6):
        r = _call(body)
        # a dropped connection (Popty deploy restart, header timeout) is retried; any answer from Popty is final
        if r.get('raw_len') == 0 and 'fetch failed' in r.get('stderr', ''):
            print('connection dropped, retrying in 60s', flush=True); time.sleep(60); continue
        return r
    return r


def _call(body):
    while os.getloadavg()[0] > 12:
        print('load gate: waiting', os.getloadavg()[0], flush=True); time.sleep(60)
    path = os.path.join(os.environ.get('CS_SCRATCH', '/tmp'), f'body-f{n}.json')
    json.dump(body, open(path, 'w'), ensure_ascii=False)
    # stdout to a FILE, not a pipe: call.cjs exits right after console.log, which cuts a big answer on a pipe (chunk f1-01).
    res_path = path + '.out'
    with open(res_path, 'w') as fh:
        out = subprocess.run(['node', os.path.join(REPO, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', AGENT,
                              'POST', '/api/production/ita_for_zho/edit-batch', '--body-file', path], stdout=fh, stderr=subprocess.PIPE, text=True)
    txt = open(res_path).read()
    try:
        return json.loads(txt)
    except Exception:
        return {'ok': False, 'raw_head': txt[:1500], 'raw_len': len(txt), 'stderr': out.stderr[-2000:]}


os.makedirs(os.path.join(HERE, 'undo'), exist_ok=True)
SKIP = int(os.environ.get('SKIP_CHUNKS', '0'))
for i, ch in enumerate(chunks, 1):
    if i <= SKIP: continue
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
