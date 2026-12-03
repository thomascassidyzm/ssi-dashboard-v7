#!/usr/bin/env python3
"""cs #328 — render 2 spa_for_zho intros in Cartesia zh f9a4b3a6 (Kai YES 3 Dec 11:31Z). argv: dry|real. HTTP to Popty only.
Texts are #300's (ops/spa-zho-aqui-apply-296/dryrun.jsonl). legoId sent so the route binds presentation_audio_id to the empty slot."""
import json, os, sys, urllib.request, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__)); dry = sys.argv[1] == 'dry'
VOICE = 'cartesia_f9a4b3a6-b44b-469f-90e3-c8e19bd30e99'
ITEMS = [('S0051L03', '西班牙语里。「朋友」。是：'), ('S0122L02', '西班牙语里。「好」。如「好主意」。是：')]
APPROVAL = "kai:2026-12-03:cs #328 Kai YES 11:31Z: record the 2 spa_for_zho intros in Cartesia Chinese narrator f9a4b3a6"
for lid, text in ITEMS:
    body = {'courseCode': 'spa_for_zho', 'role': 'presentation', 'text': text, 'voiceId': VOICE, 'legoId': lid,
            'purpose': 'cs #328 silent intro after #300 aquí fix, Kai YES 3 Dec 11:31Z', 'approval': APPROVAL, 'dryRun': dry}
    h = {'Content-Type': 'application/json', 'x-agent-id': 'kai-328', 'x-cs-conv': os.environ['CS_CONV_TOKEN']}
    req = urllib.request.Request('http://localhost:3470/api/audio/render', data=json.dumps(body).encode(), headers=h)
    try: code, j = 200, json.loads(urllib.request.urlopen(req, timeout=180).read())
    except urllib.error.HTTPError as e: code, j = e.code, json.loads(e.read() or b'{}')
    rec = {'legoId': lid, 'text': text, 'http': code, 'res': j}
    open(os.path.join(HERE, 'dryrun.jsonl' if dry else 'renders.jsonl'), 'a').write(json.dumps(rec, ensure_ascii=False) + '\n')
    print(lid, code, json.dumps(j, ensure_ascii=False)[:600])
