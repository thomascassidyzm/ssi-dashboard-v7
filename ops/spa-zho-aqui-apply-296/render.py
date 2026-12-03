#!/usr/bin/env python3
"""cs #300 — POST each item in items.json to Popty's one audio route (POST :3470/api/audio/render), course cast voice (no
override), knownText on every call. argv: dry|real. Appends to dryrun.jsonl / renders.jsonl. A presentation item carries
legoId, so a real render binds the LEGO's intro slot itself; known/target slots are linked afterwards by link.py (fill-only).
Checks Popty's dbLoadGate before every 25 calls. A refusal is recorded and never retried; items already answered in
renders.jsonl are skipped on a re-run (resume after a stop, not a retry)."""
import json, os, sys, time, urllib.request
dry = sys.argv[1] == 'dry'
items = json.load(open('items.json'))
outp = 'dryrun.jsonl' if dry else 'renders.jsonl'
done = set()
if os.path.exists(outp):
    for line in open(outp):
        r = json.loads(line); done.add((r['item'].get('legoId') or r['item'].get('phraseId'), r['item']['role']))
def gate_ok():
    try: g = json.loads(urllib.request.urlopen('http://localhost:3470/health', timeout=20).read()).get('dbLoadGate') or {}
    except Exception: return False
    return g.get('level') in (None, 'green', 'amber') and not g.get('heldBack')
out = open(outp, 'a'); tot = 0
for n, it in enumerate(items):
    k = (it.get('legoId') or it.get('phraseId'), it['role'])
    if k in done: continue
    if not dry and tot > 16000: print('STOP: 16,000-char ceiling (priced ~15.5k)', flush=True); break
    if n % 25 == 0:
        for _ in range(60):
            if gate_ok(): break
            print('waiting: gate', flush=True); time.sleep(30)
    body = {'courseCode': 'spa_for_zho', 'role': it['role'], 'text': it['text'], 'knownText': it['knownText'], 'dryRun': dry,
            'purpose': f"cs #300 spa_for_zho stray aquí fix (#193 plan, Kai Y 3 Dec 09:44Z) {k[0]}"}
    if it['role'] == 'presentation': body['legoId'] = it['legoId']
    req = urllib.request.Request('http://localhost:3470/api/audio/render', data=json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json', 'x-agent-id': 'kai-300-spa-zho-aqui'})
    try: res = json.loads(urllib.request.urlopen(req, timeout=600).read())
    except urllib.error.HTTPError as e:
        try: res = json.loads(e.read() or b'{}')
        except Exception: res = {}
        res['_http'] = e.code
    except Exception as e: res = {'ok': False, 'error': f'transport: {e}'}
    out.write(json.dumps({'item': it, 'res': res}, ensure_ascii=False) + '\n'); out.flush()
    c = res.get('charsSpent') or res.get('wouldSpendChars') or 0
    tot += c if isinstance(c, int) else 0
    print(k[0], it['role'], res.get('ok'), res.get('source'), res.get('code'), c, res.get('voiceId'), res.get('audioId'), (res.get('error') or '')[:160], flush=True)
print('TOTAL chars', tot)
