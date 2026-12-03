#!/usr/bin/env python3
# cs #200: read-back. readback.py <fresh GET /seeds> <dir with pres-<lego>.json from GET /presentation/:lego> -> readback.json
# Pure: reads saved Popty answers; checks English text = plan, known clip = the clip rendered for that text, Italian unchanged.
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(sys.argv[1])); seeds = {s['seed_number']: s for s in d['seeds']}; legos, phrases = {}, {}
for s in d['seeds']:
    for l in s.get('legos') or []:
        legos[l['lego_id']] = l
        for p in l.get('basket_phrases') or []: phrases[p['id'].split(':', 1)[1]] = p
R = {}
for l in open(os.path.join(HERE, 'renders.jsonl')):
    r = json.loads(l); R[(r['role'], r['text'])] = r
plan = json.load(open(os.path.join(HERE, 'plan.json'))); rows = []
for x in plan['items']:
    o = dict(x)
    if x['kind'] == 'component':
        c = legos[x['lego']]['components'][x['index']]; o['live_known'] = c['known']; o['live_target'] = c['target']; o['live_clip'] = None
    else:
        row = seeds[x['seed']] if x['kind'] == 'seed' else legos.get(x['id']) if x['kind'] == 'lego' else phrases.get(x['id'])
        o['live_known'] = row and row['known_text']; o['live_target'] = row and row['target_text']; o['live_clip'] = row and row['known_audio_id']
    if x['status'] == 'held':
        o['result'] = 'held' if o['live_known'] == x['old'] else 'HELD-ROW-CHANGED'
    else:
        want = R.get(('known', x['new']), {}).get('audioId') if x['kind'] != 'component' else None
        o['new_clip'] = want; o['source'] = R.get(('known', x['new']), {}).get('source')
        ok_text = o['live_known'] == x['new'] and o['live_target'] == x['italian']
        ok_clip = x['kind'] == 'component' or (o['live_clip'] and o['live_clip'] == want)
        o['result'] = 'applied' if ok_text and ok_clip else ('SILENT' if ok_text and not o['live_clip'] else 'MISMATCH')
    rows.append(o)
for x in plan['intros']:
    pr = json.load(open(os.path.join(sys.argv[2], f"pres-{x['lego']}.json")))
    txt = re.sub(r'\s*<break[^>]*/>', '', pr.get('text') or '').strip()
    want = R[('presentation', x['new'])]['audioId']
    rows.append({**x, 'live_known': txt, 'live_clip': pr.get('audio_id'), 'new_clip': want, 'source': R[('presentation', x['new'])]['source'],
                 'result': 'applied' if txt == x['new'] and pr.get('audio_id') == want and 'as in' not in txt else 'MISMATCH'})
json.dump(rows, open(os.path.join(HERE, 'readback.json'), 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(Counter(r['result'] for r in rows))
for r in rows:
    if r['result'] not in ('applied', 'held'): print(r['id'], r['result'], r.get('live_known'), r.get('live_clip'), r.get('new_clip'))
