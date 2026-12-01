#!/usr/bin/env python3
"""cs #223: every clip the happy-rule plan needs, through Popty's ONE audio route. usage: render.py dry|live > out.json"""
import json,sys,urllib.request
MODE=sys.argv[1]; P=json.load(open(sys.argv[2] if len(sys.argv)>2 else 'ops/fra-happy-rule-223/plan.json'))
inv={r['id'].split(':')[1]:r for r in json.load(open('ops/fra-happy-rule-223/inventory-rows.json'))}
reqs=[]
for p in P['phrases']:
    if 'known' in p: reqs.append(('phrase',p['id'],'known',p['known']))
    if 'target' in p:
        reqs.append(('phrase',p['id'],'target1',p['target'])); reqs.append(('phrase',p['id'],'target2',p['target']))
for l in P['legos']:
    if 'known' in l: reqs.append(('lego',l['id'],'known',l['known']))
    if 'target' in l:
        reqs.append(('lego',l['id'],'target1',l['target'])); reqs.append(('lego',l['id'],'target2',l['target']))
for i in P['intros']: reqs.append(('lego',i['id'],'presentation',i['text']))
out=[]
SKIP={('S0485L01B01','target1'),('S0485L01B01','target2'),('S0485L01','target1'),('S0485L01','target2')}
for kind,id_,role,text in reqs:
    if (id_,role) in SKIP: continue
    body={"courseCode":"fra_for_eng","role":role,"text":text,"purpose":"happy rule #223 (content vs heureux, Kai 1 Dec)","dryRun":MODE!='live'}
    if role=='presentation': body['legoId']=id_
    rq=urllib.request.Request('http://localhost:3470/api/audio/render',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','x-agent-id':'kai-223'})
    try: r=json.load(urllib.request.urlopen(rq,timeout=180)); st=200
    except urllib.error.HTTPError as e:
        st=e.code; r=json.loads(e.read() or b'{}')
    out.append({"kind":kind,"id":id_,"role":role,"text":text,"status":st,"source":r.get('source'),"audioId":r.get('audioId'),"chars":r.get('charsSpent',r.get('chars')),"code":r.get('code'),"error":r.get('error'),"raw":{k:v for k,v in r.items() if k in('wouldSpend','estimatedChars','plan','voiceId','spoken','legoLinked')}})
    print(st,kind,id_,role,r.get('source'),r.get('charsSpent'),r.get('code') or '',(r.get('error') or '')[:150],file=sys.stderr)
    if MODE=='live' and st!=200: print('STOP on refusal',file=sys.stderr); break
json.dump(out,sys.stdout,ensure_ascii=False,indent=1)
