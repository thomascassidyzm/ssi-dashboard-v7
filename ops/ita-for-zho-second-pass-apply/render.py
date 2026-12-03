#!/usr/bin/env python3
"""cs #201·AO — POST each item in items.json to Popty's one audio route (POST :3470/api/audio/render), course cast voice
(no override). argv: dry|real. Appends to dryrun.jsonl / renders.jsonl. A presentation item carries legoId, so a real render
binds the LEGO's presentation slot itself; known/target slots are linked afterwards by link.py (fill-only).
A refusal is recorded and never retried."""
import json, sys, urllib.request
dry = sys.argv[1] == 'dry'
items = json.load(open('items.json'))
# refused in the dry run (EXISTS_IN_LANGUAGE: the words exist in zho only in other voices; a Cartesia take needs a re-record
# grant) — the refusal is the answer, never retried: these slots stay SILENT and are named in the results.
REFUSED = {('S0041L01', 'known'), ('S0254L01', 'known')}
items = [i for i in items if (i.get('legoId') or i.get('phraseId'), i['role']) not in REFUSED]
out = open('dryrun.jsonl' if dry else 'renders.jsonl', 'a')
tot = 0
for it in items:
    body = {'courseCode': 'ita_for_zho', 'role': it['role'], 'text': it['text'], 'dryRun': dry,
            'purpose': f"cs #201·AO ita_for_zho second pass (#954 plan item {it['item']}, Kai YES 3 Dec 00:24Z)"}
    # Intros: every ita_for_zho intro is Cartesia f9a4b3a6 since #392 (564/564); the resolver still answers Azure Xiaochen for
    # role presentation (VOICE_NOT_CAST), so the voice is named, as #269/#392 did. Known/target: the course cast, no override.
    if it['role'] == 'presentation': body['legoId'] = it['legoId']; body['voiceId'] = 'cartesia_f9a4b3a6-b44b-469f-90e3-c8e19bd30e99'
    req = urllib.request.Request('http://localhost:3470/api/audio/render', data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json', 'x-agent-id': 'kai-201-ao'})
    try: res = json.loads(urllib.request.urlopen(req, timeout=600).read())
    except urllib.error.HTTPError as e:
        res = json.loads(e.read() or b'{}'); res['_http'] = e.code
    except Exception as e: res = {'ok': False, 'error': f'transport: {e}'}
    out.write(json.dumps({'item': it, 'res': res}, ensure_ascii=False) + '\n'); out.flush()
    c = res.get('charsSpent') or res.get('wouldSpendChars') or 0
    tot += c if isinstance(c, int) else 0
    print(it.get('legoId') or it.get('phraseId'), it['role'], res.get('ok'), res.get('source'), res.get('code'), c, res.get('voiceId'), res.get('audioId'), (res.get('error') or '')[:160], flush=True)
print('TOTAL chars', tot)
