import json,sys,urllib.request
dry = sys.argv[1]=='dry'; out=open(sys.argv[2],'a')
cl=json.load(open('ops/fra-encore-again-311/change-list.json'))
only=set(sys.argv[3].split(',')) if len(sys.argv)>3 else None
tot=0
import os,time
done=set()
if os.path.exists(sys.argv[2]):
  for l in open(sys.argv[2]):
    a=json.loads(l)
    if a.get('http')==200 and a.get('audioId') and not a.get('dryRun'): done.add((a['phrase_id'],a['role'],a['text']))
T0=time.time(); BUDGET=float(os.environ.get('BUDGET','540'))
for r in cl:
  if only and r['phrase_id'] not in only: continue
  roles=['known'] if r['action']=='known-only' else ['known','target1','target2']
  for role in roles:
    text=r['after']['known'] if role=='known' else r['after']['target']
    if (r['phrase_id'],role,text) in done: continue
    if time.time()-T0>BUDGET: print('BUDGET STOP'); sys.exit(3)
    body={"courseCode":"fra_for_eng","role":role,"text":text,"purpose":"card 8 #311: again=encore rows trimmed/reworded (Kai YES 3 Dec 10:20Z)","dryRun":dry}
    if role!='known': body["knownText"]=r['after']['known']
    req=urllib.request.Request("http://localhost:3470/api/audio/render",data=json.dumps(body).encode(),headers={"Content-Type":"application/json","x-agent-id":"kai-311"})
    try:
      with urllib.request.urlopen(req,timeout=300) as resp: a=json.load(resp); st=resp.status
    except urllib.error.HTTPError as e:
      st=e.code; a=json.loads(e.read() or b'{}')
    a.update({"phrase_id":r['phrase_id'],"role":role,"text":text,"http":st})
    out.write(json.dumps(a,ensure_ascii=False)+"\n"); out.flush()
    tot+=a.get('charsSpent') or a.get('chars') or 0
    print(r['phrase_id'],role,st,a.get('source'),a.get('code',''),a.get('charsSpent',a.get('chars')),a.get('audioId',''))
print("TOTAL chars",tot)
