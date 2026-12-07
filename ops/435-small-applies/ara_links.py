#!/usr/bin/env python3
# cs #435: links for the 46 ara_lb slots #390·AQ held over budget — same logic as ../359-ara-lb-again/links.py, but reads ONLY
# this job's answers (../359-ara-lb-again/renders-real-needs-held435.jsonl), so #390's applied link batches are never rebuilt or resent.
# Rendered/library clip -> audio.link; a known slot refused EXISTS_IN_LANGUAGE links the existing eng clip (non-xAI first). Others held.
import json,os,re
D=os.path.dirname(os.path.abspath(__file__));SRCS=[D+'/../359-ara-lb-again/renders-real-needs-held435.jsonl',D+'/../359-ara-lb-again/renders-real-needs-held435b.jsonl']  # b = the last 5 after the first run was stopped at 41/46
ops=[];held=[]
for x in (json.loads(l) for f in SRCS for l in open(f)):
  if not x.get('ok') and str(x.get('error','')).lstrip().startswith('{'):
    try: x={**x,**json.loads(x['error'])}
    except Exception: pass
  aid=x.get('audioId') if x.get('ok') else None
  if not aid and 'EXISTS_IN_LANGUAGE' in str(x.get('error',''))+str(x.get('code','')) and x['role']=='known':
    ex=[(e['audioId'],e.get('voiceId','')) for e in x.get('existing') or []] or re.findall(r'([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}) \(voice ([^,]+),',str(x.get('error','')))
    ex=sorted(ex,key=lambda e:e[1].startswith('xai'))
    if ex: aid=ex[0][0]
  if not aid: held.append({k:x.get(k) for k in ('id','role','text','code')});continue
  ops.append({'op':'audio.link','target':'phrase','phrase_id':x['id'],'slot':x['role'],'audio_id':aid})
json.dump({'ops':ops},open(D+'/ara/batches/01-links.json','w'),indent=1,ensure_ascii=False)
json.dump(held,open(D+'/ara/links-held.json','w'),indent=1,ensure_ascii=False)
print('links',len(ops),'held',len(held),held)
