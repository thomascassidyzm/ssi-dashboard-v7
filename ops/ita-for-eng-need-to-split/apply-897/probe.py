#!/usr/bin/env python3
"""cs #897: dry-run render probe (Popty allows 100 dry runs/hour/caller on live) for chosen row kinds.
  python3 probe.py seed,lego,component > probe-<kinds>.jsonl"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apply import call, COURSE, PURPOSE
kinds = set(sys.argv[1].split(','))
done = {json.loads(l)['id'] for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'renders.jsonl'))}
for r in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'live-plan.json')))['apply']:
    if r['row_type'] not in kinds or r['id'] in done:
        continue
    body = {'courseCode': COURSE, 'role': 'presentation' if r['row_type'] == 'intro' else 'known', 'text': r['known_new'], 'purpose': PURPOSE, 'dryRun': True}
    if r['row_type'] == 'intro':
        body['legoId'] = r['lego']
    st, res = call('POST', '/api/audio/render', body)
    print(json.dumps({'id': r['id'], 'kind': r['row_type'], 'text': r['known_new'], 'status': st, 'code': res.get('code'), 'source': res.get('source'),
                      'would': res.get('wouldSpendChars'), 'voices': (res.get('error') or '')[:400]}, ensure_ascii=False), flush=True)
