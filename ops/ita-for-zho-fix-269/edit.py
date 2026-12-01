#!/usr/bin/env python3
"""cs #269 — POST an ops file to Popty's /edit-batch (Kai key, agent kai-269) via the committed tools/agent-admin/call.cjs.
argv: <ops.json> [--apply]. Answer saved to undo/<ops>.{dry,apply}.json (the apply answer carries undo_ops)."""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(os.path.dirname(HERE))
ops = json.load(open(sys.argv[1])); apply = '--apply' in sys.argv
while os.getloadavg()[0] > 12: import time; print('load gate', os.getloadavg()[0], flush=True); time.sleep(60)
body = {'ops': ops, **({'apply': True} if apply else {})}
os.makedirs(os.path.join(HERE, 'undo'), exist_ok=True)
stem = os.path.join(HERE, 'undo', os.path.basename(sys.argv[1]).replace('.json', '') + ('.apply' if apply else '.dry'))
json.dump(body, open(stem + '.body.json', 'w'), ensure_ascii=False)
with open(stem + '.json', 'w') as fh:
    subprocess.run(['node', os.path.join(REPO, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', 'kai-269', 'POST',
                    '/api/production/ita_for_zho/edit-batch', '--body-file', stem + '.body.json'], stdout=fh, text=True)
os.remove(stem + '.body.json')
r = json.load(open(stem + '.json'))
print(json.dumps({k: r.get(k) for k in ('ok', 'applied', 'event_id', 'error', 'code')}, ensure_ascii=False))
for x in r.get('results', []): print(' ', json.dumps(x, ensure_ascii=False)[:300])
