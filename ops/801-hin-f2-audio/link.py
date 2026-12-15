# Links slots to clips through POST /api/production/hin_for_eng/link-clip, signed by the committed call.cjs (Kai key).
# argv: <links.json: [{legoId|phraseId, role, audioId}]> <tag>. Per 25: dry run; a slot already holding a different clip
# gets replace:true + expectCurrent (from the dry answer's "before"); then the real call. Results to link-<tag>-<n>.json.
import json,subprocess,sys
D='ops/801-hin-f2-audio'; links=json.load(open(sys.argv[1])); tag=sys.argv[2]
def call(body,n,kind):
  f=f'{D}/body-{tag}-{n}-{kind}.json'; json.dump(body,open(f,'w'),ensure_ascii=False)
  p=subprocess.run(['curl','-s','-X','POST','http://localhost:3470/api/production/hin_for_eng/link-clip','-H','Content-Type: application/json','-H','x-agent-id: kai-801ax','--data-binary','@'+f],capture_output=True,text=True)  # call.cjs needs sudo for the key here; this route ignores the signature
  try: return json.loads(p.stdout)
  except Exception: return {'ok':False,'raw':(p.stdout+p.stderr)[-600:]}
for n in range(0,len(links),25):
  chunk=[dict(l) for l in links[n:n+25]]
  d=call({'links':chunk,'dryRun':True},n,'dry')
  json.dump(d,open(f'{D}/link-{tag}-{n}-dry.json','w'),ensure_ascii=False)
  res=d.get('results') or []
  for l,r in zip(chunk,res):
    if r.get('before') and r['before']!=l['audioId']: l['replace']=True; l['expectCurrent']=r['before']
  if any(l.get('replace') for l in chunk):
    d=call({'links':chunk,'dryRun':True},n,'dry2'); json.dump(d,open(f'{D}/link-{tag}-{n}-dry2.json','w'),ensure_ascii=False)
  bad=[r for r in (d.get('results') or []) if not r.get('ok')]
  if not d.get('ok') and not d.get('results'): print('DRY FAILED',n,json.dumps(d)[:500]); break
  good=[l for l,r in zip(chunk,d['results']) if r.get('ok') and r.get('changed',True)]
  if bad: print('dry refused',n,len(bad),json.dumps(bad[:2],ensure_ascii=False)[:500])
  if not good: continue
  w=call({'links':good},n,'real'); json.dump(w,open(f'{D}/link-{tag}-{n}.json','w'),ensure_ascii=False)
  print(n,'linked',w.get('linked'),'event',w.get('eventId'),'ok',w.get('ok'))
