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
        if (r.get('ok') and r.get('audioId')) or r.get('linkExisting'): done.add((r['role'], r['text']))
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
    # EXISTS_IN_LANGUAGE is an answer, not a failure: the words are already recorded in English in another voice. The route
    # names the clips and says to link one; nothing is rendered. Own-course clip first, then another course's known clip.
    if a.get('code') == 'EXISTS_IN_LANGUAGE' and a.get('existing'):
        ex = sorted(a['existing'], key=lambda e: (e.get('courseCode') != 'ita_for_eng', e.get('side') != 'known', 'Sonia' not in (e.get('voiceId') or '')))
        rec['existing'] = a['existing']; rec['linkExisting'] = ex[0].get('audioId')
    if dry: rec['raw'] = {k: v for k, v in a.items() if k not in ('ok',)}
    open(out, 'a').write(json.dumps(rec, ensure_ascii=False) + '\n')
    total += rec['charsSpent'] or 0
    print(('DRY ' if dry else '') + f"{r['role']} \"{r['text']}\" -> {a.get('source') if a.get('ok') else 'REFUSED ' + str(a.get('code'))} {a.get('audioId') or ''} {rec['error'] or ''}", flush=True)
    if not a.get('ok') and not dry and not rec.get('linkExisting'): print('refusal is the answer: stopping'); break
print(f'chars spent this run: {total}')
