# Builds edit batches (<=25 ops, one LEGO never split) from spec.py against a live script-view dump (argv[1]).
import json,sys,os
here=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,here)
from spec import SPEC
S=json.load(open(sys.argv[1])); L={l['lego_id']:l for s in S for l in s['legos']}
groups=[];miss=[]
for lid,sp in SPEC.items():
  l=L[lid]; ops=[]
  if sp['lego']=='DELETE':
    ops.append({'op':'lego.delete','lego_id':lid,'cascade_phrases':True,'expect':{'known_text':l['known_text'],'target_text':l['target_text']}})
  else:
    k,t,r=sp['lego']
    ops.append({'op':'lego.update','lego_id':lid,'set':{'known_text':k,'target_text':t,'target_text_roman':r},'expect':{'known_text':l['known_text'],'target_text':l['target_text']}})
    byS={p['id'].split(lid)[-1]:p for p in l['phrases'] if ':' in p['id']}
    for s,v in sorted(sp['rows'].items(),key=lambda kv:'UBC'.index(kv[0][0])):
      p=byS.get(s)
      if not p: miss.append(lid+s); continue
      ex={'known_text':p['known_text'],'target_text':p['target_text']}
      if v=='DEL': ops.append({'op':'phrase.delete','phrase_id':p['id'],'expect':ex}); continue
      k,t,r=v; st={'known_text':k}
      if t!=p['target_text']: st.update(target_text=t,target_text_roman=r)
      if st=={'known_text':p['known_text']}: continue
      ops.append({'op':'phrase.update','phrase_id':p['id'],'set':st,'expect':ex})
  groups.append(ops)
batches=[[]]
for g in groups:
  if len(batches[-1])+len(g)>25: batches.append([])
  batches[-1]+=g
for i,b in enumerate(batches,1): json.dump({'ops':b},open(os.path.join(here,f'batch-{i}.json'),'w'),ensure_ascii=False,indent=1)
print('missing',miss); print([len(b) for b in batches], sum(map(len,batches)))
