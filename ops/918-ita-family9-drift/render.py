#!/usr/bin/env python3
# cs #921: one call to the ONE audio route (tools/audio/render.cjs -> POST :3470/api/audio/render) per distinct
# (role, text) in plan.json. Library first, no retries; a refusal is recorded and the run stops.
#   render.py --dry   -> $CS_SCRATCH/dry-renders.jsonl      render.py   -> renders.jsonl (appends; skips texts already done)
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
dry = '--dry' in sys.argv
out = os.path.join(os.environ['CS_SCRATCH'], 'dry-renders.jsonl') if dry else os.path.join(HERE, 'renders.jsonl')
done = set()
if os.path.exists(out) and not dry:
    for l in open(out):
        r = json.loads(l)
        if r.get('ok') and r.get('audioId'): done.add((r['role'], r['text']))
if dry and os.path.exists(out): os.remove(out)
plan = json.load(open(os.path.join(HERE, 'plan.json'))); total = 0
for r in plan['renders']:
    if (r['role'], r['text']) in done: continue
    args = ['node', os.path.join(ROOT, 'tools/audio/render.cjs'), '--course', 'ita_for_eng', '--role', r['role'], '--text', r['text'],
            '--purpose', 'kai: ita_for_eng family 9 seed/LEGO drift (cs #921, Kai YES 2 Dec 12:46Z)', '--job', '#921']
    if dry: args.append('--dry-run')
    p = subprocess.run(args, capture_output=True, text=True, env={**os.environ, 'AGENT_ID': 'kai-921'})
    try: a = json.loads(p.stdout)
    except Exception: a = {'ok': False, 'error': (p.stdout + p.stderr)[-500:]}
    rec = {'role': r['role'], 'text': r['text'], 'ok': bool(a.get('ok')), 'source': a.get('source'), 'audioId': a.get('audioId'),
           's3Key': a.get('s3Key'), 'charsSpent': a.get('charsSpent', 0), 'chars': len(r['text']), 'code': a.get('code'),
           'wouldSpend': a.get('wouldSpendChars', 0), 'exit': p.returncode,
           'error': None if a.get('ok') else (a.get('error') or a.get('message') or a.get('code'))}
    # EXISTS_IN_LANGUAGE: the words exist in English in ANOTHER voice (older Azure Sonia clips, other courses). Kai's room,
    # 2 Dec: never link those; re-record in ita_for_eng's own English voice under Kai's family-9 YES. So the SAME ask goes
    # once more with the kai: approval (the route verifies it against this conversation's seat). Not sent with --dry-run.
    if a.get('code') == 'EXISTS_IN_LANGUAGE' and not dry:
        rec['existing'] = a.get('existing')
        p = subprocess.run(args + ['--approval', 'kai:2026-12-02:family 9 YES 12:46Z, course voice not Sonia (cs #921)'],
                           capture_output=True, text=True, env={**os.environ, 'AGENT_ID': 'kai-921'})
        try: a = json.loads(p.stdout)
        except Exception: a = {'ok': False, 'error': (p.stdout + p.stderr)[-500:]}
        rec.update(ok=bool(a.get('ok')), source=a.get('source'), audioId=a.get('audioId'), s3Key=a.get('s3Key'), charsSpent=a.get('charsSpent', 0),
                   code=a.get('code'), exit=p.returncode, approved=True, error=None if a.get('ok') else (a.get('error') or a.get('message') or a.get('code')))
    if dry: rec['raw'] = {k: v for k, v in a.items() if k not in ('ok',)}
    open(out, 'a').write(json.dumps(rec, ensure_ascii=False) + '\n')
    total += rec['charsSpent'] or 0
    print(('DRY ' if dry else '') + f"{r['role']} \"{r['text']}\" -> {a.get('source') if a.get('ok') else 'REFUSED ' + str(a.get('code'))} {a.get('audioId') or ''} {rec['error'] or ''}", flush=True)
    if not a.get('ok') and not dry: print('refusal is the answer: stopping'); break
print(f'chars spent this run: {total}')
