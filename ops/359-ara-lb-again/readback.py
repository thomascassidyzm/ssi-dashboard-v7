#!/usr/bin/env python3
# cs #359·AQ / #390·AQ: read-only. From a Popty GET /api/production/ara_lb_for_eng/seeds dump (argv1):
# every phrase.update row carries its planned text, which of its slots (known/target1/target2) are null, the new LEGO
# S0490L04's slots, silent slots course-wide. Writes argv2 (default readback.json) and needs.json (render.cjs real input).
import json,sys,glob,os
D=os.path.dirname(os.path.abspath(__file__));d=json.load(open(sys.argv[1]))
ph={};lg={}
for s in d['seeds']:
  for l in s['legos']:
    lg[l['lego_id']]=l
    for p in l['basket_phrases']: ph[p['id']]=p
upd={}
for f in sorted(glob.glob(D+'/batches/*upd*.json')):
  for o in json.load(open(f))['ops']: upd[o['phrase_id']]=o
dele=[o['phrase_id'] for f in glob.glob(D+'/batches/*del*.json') for o in json.load(open(f))['ops']]
out={'updated':len(upd),'text_ok':0,'text_bad':[],'missing':[],'deleted_still_live':[x for x in dele if x in ph],'needs':[],'course_silent':[]}
needs=[]
for pid,o in upd.items():
  p=ph.get(pid)
  if not p: out['missing'].append(pid);continue
  want={**{k:v for k,v in o['expect'].items()},**o['set']}
  if all(p[k]==v for k,v in want.items()): out['text_ok']+=1
  else: out['text_bad'].append({'id':pid,'want':want,'now':{k:p[k] for k in want}})
  for r in ('known','target1','target2'):
    if not p.get(r+'_audio_id'):
      n={'id':pid,'role':r,'text':p['known_text'] if r=='known' else p['target_text']}
      if r!='known': n['known']=p['known_text']
      needs.append(n)
L=lg.get('S0490L04')
for r in ('known','target1','target2'):
  if L and not L.get(r+'_audio_id'):
    n={'id':'S0490L04','role':r,'text':L['known_text'] if r=='known' else L['target_text']}
    if r!='known': n['known']=L['known_text']
    needs.append(n)
for pid,p in ph.items():
  for r in ('known','target1','target2'):
    if not p.get(r+'_audio_id'): out['course_silent'].append(pid+' '+r)
out['needs']=needs;out['lego_S0490L04']={k:L.get(k) for k in ('known_text','target_text','known_audio_id','target1_audio_id','target2_audio_id','presentation_audio_id')} if L else None
json.dump(out,open(sys.argv[2] if len(sys.argv)>2 else D+'/readback.json','w'),indent=1,ensure_ascii=False)
json.dump(needs,open(D+'/needs.json','w'),indent=1,ensure_ascii=False)
print('updated',len(upd),'text_ok',out['text_ok'],'bad',len(out['text_bad']),'missing',out['missing'],'deleted_live',len(out['deleted_still_live']),'needs',len(needs),'course_silent',len(out['course_silent']))
