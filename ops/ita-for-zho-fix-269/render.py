#!/usr/bin/env python3
"""cs #269 — POST each item in items.json to Popty's one audio route. argv: dry|real [part,...]. Appends to renders.jsonl / dryrun.jsonl.
Presentation items carry legoId so a real render binds the LEGO's presentation slot itself (audio-render-entry bindPresentation).
The approval item sends this conversation's x-cs-conv (CS_CONV_TOKEN env) so Popty can verify the Kai seat."""
import json, sys, os, urllib.request
dry = sys.argv[1] == 'dry'
parts = set(int(x) for x in sys.argv[2].split(',')) if len(sys.argv) > 2 else None
only = set(sys.argv[3].split(',')) if len(sys.argv) > 3 else None
items = json.load(open('items.json'))
out = open('dryrun.jsonl' if dry else 'renders.jsonl', 'a')
tot = 0
for it in items:
    if parts and it['part'] not in parts: continue
    if only and f"{it['legoId']}:{it['role']}" not in only: continue
    body = {'courseCode': 'ita_for_zho', 'role': it['role'], 'text': it['text'], 'dryRun': dry,
            'purpose': f"cs #269 follow-up to #219 (part {it['part']}, {it['legoId']})"}
    if it['role'] == 'presentation': body['legoId'] = it['legoId']
    if it.get('voiceId'): body['voiceId'] = it['voiceId']
    h = {'Content-Type': 'application/json', 'x-agent-id': 'kai-269'}
    if it.get('approval'):
        body['approval'] = it['approval']; h['x-cs-conv'] = os.environ['CS_CONV_TOKEN']
    req = urllib.request.Request('http://localhost:3470/api/audio/render', data=json.dumps(body).encode(), headers=h)
    try:
        res = json.loads(urllib.request.urlopen(req, timeout=300).read())
    except urllib.error.HTTPError as e:
        res = json.loads(e.read() or b'{}'); res['_http'] = e.code
    rec = {'item': it, 'res': res}
    out.write(json.dumps(rec, ensure_ascii=False) + '\n'); out.flush()
    c = res.get('charsSpent') or res.get('wouldSpendChars') or 0
    tot += c if isinstance(c, int) else 0
    print(it['legoId'], it['role'], res.get('ok'), res.get('source'), res.get('code'), c, res.get('voiceId'), res.get('audioId'), res.get('genderPrep'), (res.get('error') or '')[:200])
print('TOTAL chars', tot)
