# Builds the f1 edit batches from ops/771-hin-f1/spec.json against a LIVE script-view dump (argv[1] = live.json).
# Every op carries expect = the live before-state; drift aborts the batch. Output: ops/771-hin-f1/batch-<n>.json
import json,sys,os
here=os.path.dirname(os.path.abspath(__file__))
spec=json.load(open(os.path.join(here,'spec.json')))
live=json.load(open(sys.argv[1]))
L=live['L']
ROMAN=json.load(open(os.path.join(here,'roman.json')))
FOLLOW={'S0263L02B01':None,'S0201L02B01':None,'S0202L03B01':None,'S0203L02B01':None,'S0205L02B01':None,'S0206L02B01':None,
 'S0208L01B01':None,'S0210L01B01':None,'S0212L01B01':None,'S0152L03B01':None,'S0152L03B02':'so ','S0182L03B01':None,
 'S0183L03B01':None,'S0190L03B01':None,'S0195L03B01':None,'S0196L02B01':None,'S0198L02B01':None,'S0200L01B01':None,
 'S0200L02B01':None,'S0200L05B01':None}
ops=[];log=[]
def pid(p): return p['id']
def short(p): return p['id'].split(':')[-1]
dels=set(spec['delete'])
for lid,l in sorted(L.items()):
  if lid in spec['legos']:
    nk,nt=spec['legos'][lid]
    ops.append({'op':'lego.update','lego_id':lid,'set':dict({'known_text':nk,'target_text':nt},**({'target_text_roman':ROMAN[nt]} if nt!=l['target_text'] else {})),'expect':{'known_text':l['known_text'],'target_text':l['target_text']}})
    for p in l['phrases']:
      s=short(p)
      if s in dels:
        ops.append({'op':'phrase.delete','phrase_id':pid(p),'expect':{'known_text':p['known_text'],'target_text':p['target_text']}}); log.append(('del',s,p['known_text'],p['target_text'])); continue
      if p['type']=='lego_debut': continue  # synthesised from the LEGO row by script-view; the lego.update is its edit
      if s.endswith('B01') and p['target_text']==l['target_text']:
        if (p['known_text'],p['target_text'])!=(nk,nt):
          ops.append({'op':'phrase.update','phrase_id':pid(p),'set':dict({'known_text':nk,'target_text':nt},**({'target_text_roman':ROMAN[nt]} if nt!=p['target_text'] else {})),'expect':{'known_text':p['known_text'],'target_text':p['target_text']}}); log.append(('upd',s,p['known_text']+' = '+p['target_text'],nk+' = '+nt))
  for p in l['phrases']:
    s=short(p)
    if s in spec['rows']:
      nk,nt=spec['rows'][s]
      ops.append({'op':'phrase.update','phrase_id':pid(p),'set':dict({'known_text':nk,'target_text':nt},**({'target_text_roman':ROMAN[nt]} if nt!=p['target_text'] else {})),'expect':{'known_text':p['known_text'],'target_text':p['target_text']}}); log.append(('upd',s,p['known_text'],nk))
    if s in FOLLOW:
      nk=(FOLLOW[s] or '')+l['known_text']
      ops.append({'op':'phrase.update','phrase_id':pid(p),'set':{'known_text':nk},'expect':{'known_text':p['known_text'],'target_text':p['target_text']}}); log.append(('upd',s,p['known_text'],nk))
# drop ops already live (re-run after a partial apply)
ops=[o for o in ops if o['op']=='phrase.delete' or any(o['expect'].get(k,o['set'][k])!=o['set'][k] for k in o['set'] if k!='target_text_roman')]
# split by seed into batches <=90 ops
def seed_of(o):
  k=o.get('lego_id') or o['phrase_id'].split(':')[-1]
  if k.startswith('S'): return int(k[1:5])
  for lid,l in L.items():
    if any(p['id']==o['phrase_id'] for p in l['phrases']): return int(lid[1:5])
ops.sort(key=lambda o:(seed_of(o),o['op']!='lego.update'))
batches=[[]]
cur=None
for o in ops:
  sd=seed_of(o)
  if len(batches[-1])>=85 and sd!=cur: batches.append([])
  batches[-1].append(o); cur=sd
for i,b in enumerate(batches,1):
  json.dump({'ops':b,'apply':False},open(os.path.join(here,f'batch-{i}.json'),'w'),ensure_ascii=False,indent=1)
print(len(ops),'ops in',[len(b) for b in batches]); 
json.dump(log,open(os.path.join(here,'row-log.json'),'w'),ensure_ascii=False,indent=0)
