#!/usr/bin/env python3
# cs #200: one call per distinct English string (and per intro) to the ONE audio route, tools/audio/render.cjs
# (-> POST :3470/api/audio/render), role known / presentation, course voice (no --voice). Library first, no retries:
# a refusal is recorded and the run stops. Rows were written first (event c3bdbf43). Appends renders.jsonl; skips done texts.
import json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
out = os.path.join(HERE, 'renders.jsonl'); done = set()
if os.path.exists(out):
    for l in open(out):
        r = json.loads(l)
        if r.get('ok'): done.add((r['role'], r['text']))
plan = json.load(open(os.path.join(HERE, 'plan.json')))
asks = [('known', t, None) for t in plan['distinct_known']] + [('presentation', x['new'], x['lego']) for x in plan['intros']]
total = 0
for role, text, lego in asks:
    if (role, text) in done: continue
    args = ['node', os.path.join(ROOT, 'tools/audio/render.cjs'), '--course', 'ita_for_eng', '--role', role, '--text', text,
            '--purpose', "cs #200: Kai '1. Yes' 3 Dec 00:24Z, non riesco a -> I'm not able to (block A, #980 d/01044645)", '--job', '#200']
    if lego: args += ['--lego', lego]
    p = subprocess.run(args, capture_output=True, text=True, env={**os.environ, 'AGENT_ID': 'kai-cs-200'})
    try: a = json.loads(p.stdout)
    except Exception: a = {'ok': False, 'error': (p.stdout + p.stderr)[-500:]}
    rec = {'role': role, 'text': text, 'lego': lego, 'ok': bool(a.get('ok')), 'source': a.get('source'), 'audioId': a.get('audioId'),
           'charsSpent': a.get('charsSpent', 0) or 0, 'legoLinked': a.get('legoLinked'), 'editEventId': a.get('editEventId'),
           'code': a.get('code'), 'error': None if a.get('ok') else (a.get('error') or a.get('message') or a.get('code')), 'existing': a.get('existing')}
    open(out, 'a').write(json.dumps(rec, ensure_ascii=False) + '\n'); total += rec['charsSpent']
    print(f"{role} \"{text}\" -> {rec['source'] if rec['ok'] else 'REFUSED ' + str(rec['code'])} {rec['audioId'] or ''} {rec['error'] or ''}", flush=True)
    if not rec['ok']: print('refusal is the answer: stopping'); break
print('chars spent this run:', total)
