#!/usr/bin/env python3
"""cs #223: read every touched LEGO's basket + LEGO intro back through Popty; check plan text and non-null audio. usage: readback.py > readback.json"""
import json,urllib.request,sys
P=json.load(open('ops/fra-happy-rule-223/plan.json'))
def get(u): return json.load(urllib.request.urlopen(urllib.request.Request('http://localhost:3470'+u,headers={'x-agent-id':'kai-223'}),timeout=120))
legos=sorted({x['id'][:8] for x in P['phrases']+P['deletes']}|{l['id'] for l in P['legos']}|{i['id'] for i in P['intros']}|{'S0656L01','S0122L01'})
rows={};out={'phrases':[],'deleted_still_present':[],'intros':[]}
for l in legos:
    for p in get(f'/api/production/fra_for_eng/lego/{l}/basket')['phrases']: rows[p['id'].split(':')[1]]=p
    pr=get(f'/api/production/fra_for_eng/presentation/{l}'); out['intros'].append({'lego':l,'text':pr.get('text'),'audio_id':pr.get('audio_id')})
bad=0
for x in P['phrases']:
    r=rows.get(x['id']); ok=bool(r) and r['known_text']==x.get('known',r['known_text']) and r['target_text']==x.get('target',r['target_text']) and all(r[s] for s in('known_audio_id','target1_audio_id','target2_audio_id'))
    bad+=not ok; out['phrases'].append({'id':x['id'],'ok':ok,'known':r and r['known_text'],'target':r and r['target_text'],'known_audio_id':r and r['known_audio_id'],'target1_audio_id':r and r['target1_audio_id'],'target2_audio_id':r and r['target2_audio_id']})
for x in P['deletes']:
    if x['id'] in rows: out['deleted_still_present'].append(x['id'])
out['silent_in_touched_legos']=[k for k,r in rows.items() if not all(r[s] for s in('known_audio_id','target1_audio_id','target2_audio_id'))]
json.dump(out,sys.stdout,ensure_ascii=False,indent=1)
print('phrases bad',bad,'| deleted still present',len(out['deleted_still_present']),'| silent rows in touched LEGOs',out['silent_in_touched_legos'],'| intros w/o audio',[i['lego'] for i in out['intros'] if not i['audio_id']],file=sys.stderr)
