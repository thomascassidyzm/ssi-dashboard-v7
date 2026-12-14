# read-only: compares saved Popty GET answer to #410's applied 'after' states
import json,sys
B='/home/tomcassidy/watson-work/ssi-dashboard-v7/508-gle-v2-eoghan-rulings-re-plan-re/ops/gle-v2-final-pass-2026-11-17/'
d=json.load(open('live.json'))
S={s['seed_number']:s for s in d['seeds']}
L={l['lego_id']:l for s in d['seeds'] for l in s.get('legos',[])}
P={p['id']:p for l in L.values() for p in l.get('basket_phrases',[])}
for s in d['seeds']:
  for l in s.get('legos',[]):
    for p in l.get('basket_phrases',[]):
      if (p.get('updated_at') or '')>'2026-11-17T23': print('SINCE',p['id'],p['known_text'],'|',p['target_text'])
  for o in [s]+s.get('legos',[]):
    if (o.get('updated_at') or '')>'2026-11-17T23': print('SINCE',o.get('lego_id') or o['seed_number'],o['known_text'],'|',o['target_text'])
F=['known_text','target_text']
for f in ['apply-batch-1.json','apply-move-166.json','apply-fixes.json']:
  r=json.load(open(B+f)); ok=bad=0
  for x in r['results']:
    a=x.get('after'); k=x['key']; op=x['op']
    if op.startswith('seed'): live=S.get(k['seed_number']); kid=k['seed_number']
    elif op.startswith('lego'): kid=k.get('lego_id'); live=L.get(kid)
    else: kid=k.get('phrase_id') or k.get('id'); live=P.get(kid)
    if op.endswith('delete'):
      gone = live is None or (a and live and live.get('id')!=x.get('before',{}).get('id'))
      if gone: ok+=1
      else: bad+=1; print('DEL-BACK',f,kid,live['known_text'],'|',live['target_text'])
      continue
    if live is None: bad+=1; print('MISSING',f,op,kid,a and a.get('target_text')); continue
    diff=[(c,a.get(c),live.get(c)) for c in F if a and c in a and a.get(c)!=live.get(c)]
    if diff: bad+=1; print('DIFF',f,op,kid,diff)
    else: ok+=1
  print(f,'ok',ok,'bad',bad)
