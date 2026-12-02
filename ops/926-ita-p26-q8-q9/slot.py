# Kai's hard rule (2 Dec): no SSi DB write batch while Popty's load gate is red or >=3 other SSi writers are active.
# Writers = running surface jobs whose label names an SSi course / Italian and a write verb, minus plan/read-only ones.
# Heuristic, not a ledger: Popty's own per-agent call log is not readable from a worker. Exit 0 = slot free.
import json,os,re,sys,urllib.request
SELF='e7c972fc-d093-42b6-8d83-0f8ccd16ceb6'
h=json.load(urllib.request.urlopen('http://localhost:3470/health',timeout=20)).get('dbLoadGate',{})
req=urllib.request.Request('http://localhost:4317/api/jobs?limit=200',headers={'x-cs-conv':os.environ['CS_CONV_TOKEN']})
d=json.load(urllib.request.urlopen(req,timeout=20)); d=d.get('jobs',d) if isinstance(d,dict) else d
W=[]
for j in d:
  if j.get('status')!='running' or j.get('id')==SELF: continue
  l=j.get('label') or ''
  if not re.search(r'[a-z]{3}(_[a-z]{2})?_for_[a-z]{3}|\bita\b|Italian|Welsh|cym|pod',l,re.I): continue
  if re.search(r'PLAN ONLY|plan\b|read-only|READ-ONLY|no writes|investigat|audit|scan|census|verify|fact sheet',l,re.I) and not re.search(r'then fix',l,re.I): continue
  if re.search(r'APPLY|apply|fix|split|rewrite|re-?cut|swap|band|render|take|switch|insert|delete|ending',l,re.I): W.append(l[:70])
level=h.get('level')
ok= level!='red' and len(W)<3
print(json.dumps({'ok':ok,'gate':level,'rate':h.get('rate'),'writers':len(W),'who':W}))
sys.exit(0 if ok else 1)
