#!/usr/bin/env python3
# cs #325: read-only. From a Popty GET /seeds dump (argv1): planned text on the 7 rows, their slots vs the renders, silent slots in seeds 155/217/630.
import json,sys
d=json.load(open(sys.argv[1]));plan={r['id']:r for r in json.load(open('plan.json'))}
ren={(x['id'],x['role']):x.get('audioId') for x in map(json.loads,open('renders-real.jsonl'))}
out={'rows':[],'silent':[],'unlinked':[]}
for s in d['seeds']:
  if s['seed_number'] not in (155,217,630): continue
  for l in s['legos']:
    for p in l['basket_phrases']:
      for r in ('known','target1','target2'):
        if not p.get(r+'_audio_id'): out['silent'].append(p['id']+' '+r)
      if p['id'] in plan:
        pl=plan[p['id']];ok=p['known_text']==pl['known'][1] and p['target_text']==pl['target'][1]
        for r in ('known','target1','target2'):
          if (p['id'],r) in ren and p.get(r+'_audio_id')!=ren[(p['id'],r)]: out['unlinked'].append({'id':p['id'],'slot':r,'audio_id':ren[(p['id'],r)],'now':p.get(r+'_audio_id')})
        out['rows'].append({'id':p['id'],'text_ok':ok,'known':p['known_audio_id'],'t1':p['target1_audio_id'],'t2':p['target2_audio_id']})
json.dump(out,open(sys.argv[2] if len(sys.argv)>2 else 'readback.json','w'),indent=1)
print('rows',len(out['rows']),'text_ok',sum(r['text_ok'] for r in out['rows']),'silent',out['silent'],'unlinked',len(out['unlinked']))
for u in out['unlinked']: print(u)
