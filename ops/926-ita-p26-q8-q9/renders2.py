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
def call(body):
  req=urllib.request.Request('http://localhost:3470/api/audio/render',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','x-agent-id':'kai-926'})
  try: return json.load(urllib.request.urlopen(req,timeout=300))
  except urllib.error.HTTPError as e: return {'http':e.code,'body':e.read().decode()[:400]}
for role,text,why in items:
  if 'sprecando' in text: continue
  body={"courseCode":"ita_for_eng","role":role,"text":text,"purpose":why,"dryRun":True}
  dr=done.get((role,text))
  if not dr or not dr.get('ok'):
    dr=call(body); open('renders-dry.jsonl','a').write(json.dumps({'role':role,'text':text,'r':dr},ensure_ascii=False)+'\n')
  if not dr.get('ok'): print('HOLD',role,text,json.dumps(dr)[:200],flush=True); continue
  body['dryRun']=False; r=call(body)
  open('renders-apply.jsonl','a').write(json.dumps({'role':role,'text':text,'r':r},ensure_ascii=False)+'\n'); print(role,text,json.dumps(r)[:160],flush=True)
  if r.get('http')==503: break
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
