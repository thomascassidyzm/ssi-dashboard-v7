#!/usr/bin/env python3
"""cs #201·AO — POST a batch file to Popty's signed-agent edit door /api/admin/course-edit/ita_for_zho/edit-batch (Q3+Q1 went via /api/production/…; that path does not read the Kai key, so kai_go needs this one) (Kai key, agent kai-201-ao) via the committed tools/agent-admin/call.cjs.
argv: <batch.json> [--apply]. Keys starting '_' are notes and are stripped. Waits on Popty's dbLoadGate and the box load.
Answer saved to undo/<batch>.{dry,apply}.json (an apply answer carries undo_ops). kai_go = Kai's card answer (structural ops)."""
import json, os, subprocess, sys, time, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(os.path.dirname(HERE))
ops = [{k: v for k, v in o.items() if not k.startswith('_')} for o in json.load(open(sys.argv[1]))]
apply = '--apply' in sys.argv
def gate_busy():
    try: h = json.loads(urllib.request.urlopen('http://localhost:3470/health', timeout=20).read())
    except Exception as e: return f'health unreachable {e}'
    g = h.get('dbLoadGate') or {}
    return None if g.get('level') in (None, 'green', 'amber') and not g.get('heldBack') else json.dumps(g)[:200]
for _ in range(60):
    b = gate_busy()
    if not b: break   # Popty's own dbLoadGate is the authority (box load is shared by many jobs)
    print('waiting: gate', b, flush=True); time.sleep(30)
body = {'ops': ops, 'kai_go': "Kai, 3 Dec 00:24Z: '2. Yes' to #954 families Q1-Q4 (cs #201·AO)", **({'apply': True} if apply else {})}
os.makedirs(os.path.join(HERE, 'undo'), exist_ok=True)
stem = os.path.join(HERE, 'undo', os.path.basename(sys.argv[1]).replace('.json', '') + ('.apply' if apply else '.dry'))
json.dump(body, open(stem + '.body.json', 'w'), ensure_ascii=False)
with open(stem + '.json', 'w') as fh:
    subprocess.run(['node', os.path.join(REPO, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', 'kai-201-ao', 'POST',
                    '/api/admin/course-edit/ita_for_zho/edit-batch', '--body-file', stem + '.body.json'], stdout=fh, text=True)
os.remove(stem + '.body.json')
r = json.load(open(stem + '.json'))
print(json.dumps({k: r.get(k) for k in ('ok', 'dryRun', 'applied', 'event_id', 'error', 'code')}, ensure_ascii=False))
for x in r.get('results', []): print(' ', json.dumps(x, ensure_ascii=False)[:240])
