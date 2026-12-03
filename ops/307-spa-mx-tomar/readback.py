#!/usr/bin/env python3
# cs #307·AO: read-back of every changed row + LEGO S0116L02 from a GET /seeds dump (argv 1): text = plan, slots filled. Writes readback.json.
import json, sys, re
d = json.load(open(sys.argv[1])); plan = json.load(open('plan.json'))
want = {r['id']: r for r in plan['rows']}; out = {'rows': [], 'silent': [], 'wrong': [], 'still_present': [], 'pre116_tomar': 0}
for s in d['seeds']:
  for l in s['legos']:
    if l['lego_id'] == 'S0116L02':
      out['lego'] = {k: l[k] for k in ('known_text', 'target_text', 'type', 'components', 'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id')}
    for p in l['basket_phrases']:
      if s['seed_number'] < 116 and re.search(r'\btom(ar|a|o|é)\b', p['target_text']): out['pre116_tomar'] += 1
      w = want.get(p['id'])
      if not w: continue
      if w['action'] == 'delete': out['still_present'].append(p['id']); continue
      if (p['known_text'], p['target_text']) != (w['after']['known_text'], w['after']['target_text']): out['wrong'].append(p['id'])
      for r in ('known', 'target1', 'target2'):
        if not p[r + '_audio_id']: out['silent'].append(f"{p['id']} {r}")
      out['rows'].append({'id': p['id'], 'known': p['known_text'], 'target': p['target_text'], **{r: p[r + '_audio_id'] for r in ('known', 'target1', 'target2')}})
json.dump(out, open('readback.json', 'w'), ensure_ascii=False, indent=1)
print('rows', len(out['rows']), 'silent', out['silent'], 'wrong', out['wrong'], 'still present', out['still_present'], 'pre-116 tomar', out['pre116_tomar']); print('LEGO', out['lego'])
