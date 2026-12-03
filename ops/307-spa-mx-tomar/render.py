#!/usr/bin/env python3
# cs #307·AO: one call per distinct (role, text) of slots.json to the ONE audio route (tools/audio/render.cjs -> POST :3470/api/audio/render),
# course voice (no --voice: the route resolves the cast), target renders carry --known (the row's English) for the gender-prep guard;
# the intro carries --lego S0116L02 (the route binds it). Rows were written first (event 4b9cabfd). argv: dry|real.
# SLOTS=<file> picks another slot list (round 2: variety-slots.json, modes variety-dry|variety-real).
# A refusal is recorded and that slot is held; never retried. Appends renders-<mode>.jsonl; skips texts already answered ok.
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); mode = sys.argv[1]
out = os.path.join(HERE, f'renders-{mode}.jsonl'); done = set()
if os.path.exists(out):
    for l in open(out):
        r = json.loads(l)
        if r.get('ok'): done.add((r['role'], r['text']))
asks = {}
for x in json.load(open(os.path.join(HERE, os.environ.get('SLOTS', 'slots.json')))): asks.setdefault((x['role'], x['text']), x)
total = 0
for (role, text), x in asks.items():
    if (role, text) in done: continue
    args = ['node', os.path.join(ROOT, 'tools/audio/render.cjs'), '--course', 'spa_mx_for_eng', '--role', role, '--text', text, '--job', '#307·AO',
            '--purpose', "cs #307·AO card 4 (Kai YES 3 Dec 10:12Z): spa_mx_for_eng tomar — rows rewritten / LEGO S0116L02 grown to podría tomar"]
    if role in ('target1', 'target2'): args += ['--known', x['known']]
    if role == 'presentation': args += ['--lego', 'S0116L02']
    if mode.endswith('dry'): args += ['--dry-run']
    p = subprocess.run(args, capture_output=True, text=True, env={**os.environ, 'AGENT_ID': 'kai-307-ao'})
    try: a = json.loads(p.stdout)
    except Exception: a = {'ok': False, 'error': (p.stdout + p.stderr)[-500:]}
    rec = {'role': role, 'text': text, 'ok': bool(a.get('ok')), 'rc': p.returncode, 'source': a.get('source'), 'audioId': a.get('audioId'), 'voiceId': a.get('voiceId'),
           'charsSpent': a.get('charsSpent', 0) or 0, 'wouldSpend': a.get('wouldSpendChars'), 'legoLinked': a.get('legoLinked'), 'editEventId': a.get('editEventId'),
           'code': a.get('code'), 'error': None if a.get('ok') else (a.get('error') or a.get('message') or a.get('code'))}
    open(out, 'a').write(json.dumps(rec, ensure_ascii=False) + '\n'); total += rec['charsSpent']
    print(f"{role:12} {text[:60]:60} -> {rec['source'] if rec['ok'] else 'REFUSED ' + str(rec['code'])} {rec['voiceId'] or ''} {rec['wouldSpend'] or rec['charsSpent']} {rec['error'] or ''}", flush=True)
print('chars spent this run:', total)
