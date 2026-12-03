#!/usr/bin/env python3
"""cs #201·AO — link every rendered (or library) known/target clip in renders.jsonl to its EMPTY slot via Popty's
/link-clip (fill-only: no replace, so a slot someone else filled meanwhile is refused, not overwritten).
argv: dry|real. Presentation clips bound themselves at render time (legoId). Answer -> undo/link.{dry,real}.json."""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(os.path.dirname(HERE))
dry = sys.argv[1] == 'dry'
links = []
for line in open(os.path.join(HERE, 'renders.jsonl')):
    r = json.loads(line); it, res = r['item'], r['res']
    if it['role'] == 'presentation' or not res.get('audioId'): continue
    k = {'legoId': it['legoId']} if it.get('legoId') else {'phraseId': 'ita_for_zho:' + it['phraseId']}
    links.append({**k, 'role': it['role'], 'audioId': res['audioId']})
body = {'dryRun': dry, 'links': links}
stem = os.path.join(HERE, 'undo', 'link.' + ('dry' if dry else 'real'))
json.dump(body, open(stem + '.body.json', 'w'), ensure_ascii=False)
with open(stem + '.json', 'w') as fh:
    subprocess.run(['node', os.path.join(REPO, 'tools/agent-admin/call.cjs'), '--key', 'kai', '--agent', 'kai-201-ao', 'POST',
                    '/api/production/ita_for_zho/link-clip', '--body-file', stem + '.body.json'], stdout=fh, text=True)
os.remove(stem + '.body.json')
print(open(stem + '.json').read()[:3000])
