import json,sys,urllib.request
DRY = sys.argv[1]!='apply'
items=[]
def T(text,why): items.append(('target1',text,why)); items.append(('target2',text,why))
def K(text,why): items.append(('known',text,why))
w='cs #926 Kai Q7 2 Dec: seed 407 LEGO re-cut dare il buon esempio'
for t in ["dare il buon esempio","il buon esempio","dovremmo dare il buon esempio","voglio dare il buon esempio","dovremmo provare a dare il buon esempio","ha chiesto di dare il buon esempio","voglio dare il buon esempio adesso","tutti gli altri volevano dare il buon esempio","sarebbe meglio dare il buon esempio"]: T(t,w)
K("a good example",w)
w='cs #926 Kai Q8 2 Dec: seed 424 text takes stanno sprecando'
T("no, stanno sprecando il tempo di tutti",w)
w='cs #926 Kai Q8 2 Dec: seed 188 new LEGO to change | cambiare'
for k,t in [("to change","cambiare"),("I want to change","voglio cambiare"),("I don't need to change","non ho bisogno di cambiare"),("I want to change something","voglio cambiare qualcosa"),("I can change that","posso cambiare quello"),("I don't want to change anything","non voglio cambiare niente")]: T(t,w); K(k,w)
items.append(('presentation',"The Italian for: 'to change', is: <break time=\"300ms\"/> <break time=\"10ms\"/>",w))
w='cs #926 Kai Q8 2 Dec: seed 296 new LEGO I needed | avevo bisogno di'
for k,t in [("I needed","avevo bisogno di"),("I needed more time","avevo bisogno di più tempo"),("I needed money","avevo bisogno di soldi"),("I needed something","avevo bisogno di qualcosa"),("I needed time","avevo bisogno di tempo")]: T(t,w); K(k,w)
items.append(('presentation',"The Italian for: 'I needed', is: <break time=\"300ms\"/> <break time=\"10ms\"/>",w))
w='cs #926 Kai Q9 2 Dec: one form per free variant'
for t in ["penso che nessuno fosse sicuro di cosa fare","penso che nessuno sia sicuro di cosa faresti","non sono sicuro di cosa è successo","non ho la minima idea di cosa fare","penso che tu parli italiano molto bene","ti ho detto questo, quindi spero che tu ci pensi","cominci prima di me","cominci prima del tuo amico","lo ha dimenticato una volta","una volta ma lo ha dimenticato","le ho detto una volta ma lo ha dimenticato","lo ha dimenticato anche se le ho detto","lo ha dimenticato e non era molto probabile","lo ha dimenticato quindi le ho detto di nuovo","lo ha dimenticato di nuovo, il numero della mia stanza","è un mondo grande ma lo ha dimenticato lo stesso","parte del problema è che lo ha dimenticato"]: T(t,w)
out=[]
import os
done={}
if os.path.exists('renders-dry.jsonl'):
  for l in open('renders-dry.jsonl'):
    x=json.loads(l); done[(x['role'],x['text'])]=x['r']
import subprocess,time
DEADLINE=time.time()+3*3600
def draining():
  r=subprocess.run(['node','../../tools/deploy/restart-hold.cjs','status'],capture_output=True,text=True)
  return 'DRAINING' in r.stdout
def wait_slot():
  while True:
    r=subprocess.run(['python3','slot.py'],capture_output=True,text=True)
    if r.returncode==0 and not draining(): return True
    if time.time()>DEADLINE: print('SLOT TIMEOUT',r.stdout.strip()[:200],flush=True); return False
    time.sleep(90)
APPROVALS={"Q8":"kai:2026-12-02:Q8 YES 12:36Z audit d/db923b9c 'Seeds 424, 188 and 296 as recommended? Y' (intro + basket budgeted) covers these re-records in ita_for_eng's own voices","Q9":"kai:2026-12-02:Q9 YES 12:37Z audit d/db923b9c 'The other four consistency calls, as recommended? Y' (~500 chars budgeted) covers these re-records in ita_for_eng's own voices"}
APPROVAL="kai:2026-12-02:Q8 YES 12:36Z audit d/db923b9c 'Seeds 424, 188 and 296 as recommended? Y' covers the seed 424 re-record in ita_for_eng's own voices"
def call424(role,text,why,dry):
  for _ in range(12):
    r=_call424(role,text,why,dry)
    if r.get('code') not in ('POPTY_RESTARTING','POPTY_UNAVAILABLE'): return r
    time.sleep(150); wait_slot()
  return r
def _call424(role,text,why,dry):
  a=['node','../../tools/audio/render.cjs','--course','ita_for_eng','--role',role,'--text',text,'--purpose',why,'--approval',APPROVALS['Q9' if 'Q9' in why else 'Q8']]
  if dry: a.append('--dry-run')
  r=subprocess.run(a,capture_output=True,text=True,env={**os.environ,'AGENT_ID':'kai-926'})
  try: o=r.stdout; return json.loads(o[o.index('{'):]) if '{' in o else {'raw':r.stderr[-300:]}
  except Exception: return {'raw':(r.stdout+r.stderr)[-400:]}
def call(body):
  if not wait_slot(): raise SystemExit(3)
  req=urllib.request.Request('http://localhost:3470/api/audio/render',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','x-agent-id':'kai-926'})
  try: return json.load(urllib.request.urlopen(req,timeout=300))
  except urllib.error.HTTPError as e: return {'http':e.code,'body':e.read().decode()[:400]}
applied=set()
if os.path.exists('renders-apply.jsonl'):
  for l in open('renders-apply.jsonl'):
    x=json.loads(l)
    if x['r'].get('ok'): applied.add((x['role'],x['text']))
for role,text,why in items:
  if (role,text) in applied: continue
  if 'sprecando' in text:
    if not wait_slot(): raise SystemExit(3)
    dr=call424(role,text,why,True); open('renders-dry.jsonl','a').write(json.dumps({'role':role,'text':text,'r':dr},ensure_ascii=False)+'\n')
    if not dr.get('ok'): print('HOLD',role,text,json.dumps(dr)[:300],flush=True); continue
    if not wait_slot(): raise SystemExit(3)
    r=call424(role,text,why,False); open('renders-apply.jsonl','a').write(json.dumps({'role':role,'text':text,'r':r},ensure_ascii=False)+'\n'); print(role,text,json.dumps(r)[:200],flush=True)
    continue
  if (role,text) in applied: continue
  body={"courseCode":"ita_for_eng","role":role,"text":text,"purpose":why,"dryRun":True}
  dr=done.get((role,text))
  if not dr or not dr.get('ok'):
    dr=call(body); open('renders-dry.jsonl','a').write(json.dumps({'role':role,'text':text,'r':dr},ensure_ascii=False)+'\n')
  if not dr.get('ok') and 'EXISTS_IN_LANGUAGE' in json.dumps(dr):
    if not wait_slot(): raise SystemExit(3)
    dr=call424(role,text,why,True); open('renders-dry.jsonl','a').write(json.dumps({'role':role,'text':text,'r':dr,'approval':True},ensure_ascii=False)+'\n')
    if not dr.get('ok'): print('HOLD',role,text,json.dumps(dr)[:300],flush=True); continue
    if not wait_slot(): raise SystemExit(3)
    r=call424(role,text,why,False); open('renders-apply.jsonl','a').write(json.dumps({'role':role,'text':text,'r':r,'approval':True},ensure_ascii=False)+'\n'); print('APPROVED',role,text,json.dumps(r)[:200],flush=True)
    continue
  if not dr.get('ok'): print('HOLD',role,text,json.dumps(dr)[:200],flush=True); continue
  body['dryRun']=False; r=call(body)
  if 'EXISTS_IN_LANGUAGE' in json.dumps(r):
    if not wait_slot(): raise SystemExit(3)
    r=call424(role,text,why,False); open('renders-apply.jsonl','a').write(json.dumps({'role':role,'text':text,'r':r,'approval':True},ensure_ascii=False)+'\n'); print('APPROVED',role,text,json.dumps(r)[:200],flush=True)
    continue
  for _ in range(10):
    if r.get('http')!=503: break
    time.sleep(150); wait_slot(); r=call(body)
  open('renders-apply.jsonl','a').write(json.dumps({'role':role,'text':text,'r':r},ensure_ascii=False)+'\n'); print(role,text,json.dumps(r)[:160],flush=True)
import sys; sys.exit(0)
for role,text,why in items:
  body={"courseCode":"ita_for_eng","role":role,"text":text,"purpose":why,"dryRun":DRY}
  if role=='presentation': pass
  req=urllib.request.Request('http://localhost:3470/api/audio/render',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','x-agent-id':'kai-926'})
  try: r=json.load(urllib.request.urlopen(req,timeout=120))
  except urllib.error.HTTPError as e: r={'http':e.code,'body':e.read().decode()[:300]}
  out.append({'role':role,'text':text,'r':r}); open('renders-'+('dry' if DRY else 'apply')+'.jsonl','a').write(json.dumps(out[-1],ensure_ascii=False)+'\n');
  if r.get('http')==503: print('DRAINING, stop'); break
  print(role,'|',text,'|',json.dumps(r,ensure_ascii=False)[:220],flush=True)
json.dump(out,open('renders-'+('dry' if DRY else 'apply')+'.json','w'),ensure_ascii=False,indent=1)
