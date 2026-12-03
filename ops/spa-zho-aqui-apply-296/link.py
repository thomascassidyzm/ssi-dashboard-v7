#!/usr/bin/env python3
"""cs #300 — link every rendered (or library) known/target clip in renders.jsonl to its EMPTY slot via Popty's /link-clip
(fill-only: no replace, so a slot someone else filled meanwhile is refused, not overwritten). Chunks of 100, gate-checked.
argv: dry|real. Presentation clips bound themselves at render time (legoId). Answers -> undo/link.<dry|real>.<n>.json.
Undo: the same link with audioId null (or the door's undo_ops)."""
import json, os, subprocess, sys, time, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(os.path.dirname(HERE))
dry = sys.argv[1] == 'dry'
links = []
for line in open(os.path.join(HERE, 'renders.jsonl')):
    r = json.loads(line); it, res = r['item'], r['res']
    if it['role'] == 'presentation': continue
    # EXISTS_IN_LANGUAGE target slots are NOT linked to the other courses' Azure takes: /link-clip refuses them VOICE_MISMATCH
    # (the spa_for_zho target cast is Cartesia b738fa95 / 21c2f7ab; undo/link-dry-attempt1/). They stay empty and are reported;
    # a Cartesia take needs a re-record grant (Kai's token from his own seat).
    if not res.get('audioId'): continue
    k = {'legoId': it['legoId']} if it.get('legoId') else {'phraseId': 'spa_for_zho:' + it['phraseId']}
    links.append({**k, 'role': it['role'], 'audioId': res['audioId']})
def gate_ok():
    try: g = json.loads(urllib.request.urlopen('http://localhost:3470/health', timeout=20).read()).get('dbLoadGate') or {}
    except Exception: return False
    return g.get('level') in (None, 'green', 'amber') and not g.get('heldBack')
for n in range(0, len(links), 100):
    for _ in range(60):
        if gate_ok(): break
        print('waiting: gate', flush=True); time.sleep(30)
    stem = os.path.join(HERE, 'undo', f"link.{'dry' if dry else 'real'}.{n // 100 + 1}")
    json.dump({'dryRun': dry, 'links': links[n:n + 100]}, open(stem + '.body.json', 'w'), ensure_ascii=False)
    with open(stem + '.json', 'w') as fh:
        subprocess.run(['node', os.path.join(REPO, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', 'kai-300-spa-zho-aqui', 'POST',
                        '/api/production/spa_for_zho/link-clip', '--body-file', stem + '.body.json'], stdout=fh, text=True)
    os.remove(stem + '.body.json')
    a = json.load(open(stem + '.json'))
    print(stem, {k: a.get(k) for k in ('ok', 'code', 'error', 'event_id', 'linked', 'refused')}, flush=True)
print(len(links), 'links')
