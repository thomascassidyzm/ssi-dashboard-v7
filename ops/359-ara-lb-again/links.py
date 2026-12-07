#!/usr/bin/env python3
# cs #390·AQ: renders-real.jsonl -> batches/12-links-N.json (audio.link through the edit door). A clip the route rendered or
# found in the library is linked to its slot; a known slot refused EXISTS_IN_LANGUAGE links an existing eng clip (non-xAI
# first, per Kai 1 Dec "xAI retired" for new work; existing xAI clips may stay) — never a re-render. Others are listed, held.
import json,os
D=os.path.dirname(os.path.abspath(__file__));ops=[];held=[]
import glob
last={}  # later files answer the same slot again (resumed runs): a success wins over an earlier refusal
for x in (json.loads(l) for f in sorted(glob.glob(D+'/renders-real*.jsonl')) if not f.endswith('-dry.jsonl') for l in open(f)):
  k=(x['id'],x['role'])
  if k not in last or not last[k].get('ok'): last[k]=x
for x in last.values():
  if not x.get('ok') and not x.get('code') and str(x.get('error','')).lstrip().startswith('{'):
    try: x={**x,**json.loads(x['error'])}  # a refusal exits non-zero: its JSON answer arrives as the error text
    except Exception: pass
  aid=x.get('audioId') if x.get('ok') else None
  if not aid and 'EXISTS_IN_LANGUAGE' in str(x.get('error',''))+str(x.get('code','')) and x['role']=='known':
    import re  # the tool keeps 800 chars of the refusal, so read '<uuid> (voice <id>, ...)' from its text
    ex=re.findall(r'([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}) \(voice ([^,]+),',x['error'])
    ex=sorted(ex,key=lambda e:e[1].startswith('xai'))
    if ex: aid=ex[0][0]; x['linked_existing']=ex[0]
  if not aid: held.append({k:x.get(k) for k in ('id','role','text','code')});continue
  o={'op':'audio.link','slot':x['role'],'audio_id':aid}
  if ':' in x['id']: o.update(target='phrase',phrase_id=x['id'])
  else: o.update(target='lego',lego_id=x['id'])
  ops.append(o)
for i in range(0,len(ops),100): json.dump({'ops':ops[i:i+100]},open(D+'/batches/12-links-%d.json'%(i//100+1),'w'),indent=1,ensure_ascii=False)  # <=100 ops per batch, like batches 02-11
json.dump(held,open(D+'/links-held.json','w'),indent=1,ensure_ascii=False)
print('links',len(ops),'held',len(held),held[:10])
