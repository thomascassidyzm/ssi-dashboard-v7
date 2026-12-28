# Rehearsal for the cs #479 fill: a pretend Popty on 127.0.0.1:39479 with temporary slots and lanes. No database, no provider.
# From the checkout, with T an empty folder:
#   python3 ops/arabic-el-fill-479/rehearsal.py $T ops/arabic-el-fill-479/lanes.json &
#   env -u CS_WAKE_TO LANES_FILE=$T/lanes.json POPTY_URL=http://127.0.0.1:39479 node tools/audio/arabic-el-fill.cjs fill --parallel 2 --idle-min 0
# Pass: held while memory reads 900 MB, lanes open one by one, max 2, no "ASKED AGAIN".
import json,sys,os,time,threading,datetime
from http.server import *
T=sys.argv[1]; real=json.load(open(sys.argv[2]))
now=datetime.datetime.now(datetime.timezone.utc)
iso=lambda d:d.strftime('%Y-%m-%dT%H:%M:%SZ')
c=dict(real); c['evidence']=T+'/ev'; c['db']=dict(real['db'],memoryDir=T+'/mem',rowsPerHour=36000,hours=[[iso(now-datetime.timedelta(hours=1)),iso(now+datetime.timedelta(hours=1))]])
c['lanes']=[{k:v for k,v in l.items() if k not in('hold','slotsFrom','speaker','onlyVoice')}|({'voiceId':l.get('voiceId') or 'x'}) for l in real['lanes'][:3]]
os.makedirs(T+'/mem',exist_ok=True); os.makedirs(T+'/ev',exist_ok=True)
for l in c['lanes']:
    os.makedirs(T+'/ev/'+l['name'],exist_ok=True)
    json.dump([['phrase',str(i),'text %s %d'%(l['name'],i),None] for i in range(20)],open(T+'/ev/'+l['name']+'/slots.json','w'))
# The first lane starts with the real run's recorded clips: ten of its slots hold words already recorded, and none may be asked for again.
R=real['evidence']+'/eg-t2/render.jsonl'; done=[json.loads(x)['text'] for x in open(R)]
open(T+'/ev/eg-t2/render.jsonl','w').write(open(R).read())
json.dump([['phrase',str(i),done[i*30] if i<10 else 'text eg-t2 %d'%i,None] for i in range(20)],open(T+'/ev/eg-t2/slots.json','w'))
json.dump({'go':True,'at':iso(now),'perChar':.2},open(T+'/ev/rate.json','w')); json.dump(c,open(T+'/lanes.json','w'))
def mem(mb): open(T+'/mem/'+iso(now)[:10]+'.jsonl','a').write(json.dumps({'at':iso(datetime.datetime.now(datetime.timezone.utc)),'freeMB':mb})+'\n')
mem(900); threading.Timer(10,mem,[1500]).start()
L=threading.Lock(); st={'n':0,'max':0}; t0=time.time()
class H(BaseHTTPRequestHandler):
    def log_message(s,*a):pass
    def go(s):
        b=json.loads(s.rfile.read(int(s.headers.get('content-length') or 0)) or '{}'); p=s.path; r={}
        db='health' not in p and 'usage' not in p
        if db:
            if b.get('text') in done and not b.get('dryRun'): print('ASKED AGAIN',b['text'],flush=True)
            with L: st['n']+=1; st['max']=max(st['max'],st['n'])
            time.sleep(.3)
        if 'health' in p: r={'dbLoadGate':{'level':'green','signal':{'ok':True,'allWaiting':0}}}
        elif 'usage' in p: r={'usedChars':1000,'limitChars':9000000}
        elif 'voice-config' in p: r={'voices':{l['role']:{'voiceId':l['voiceId'],'settings':{'model':'eleven_v4_turbo','stability':1,'speed':1}} for l in c['lanes'] if '/'+l['course']+'/' in p}}
        else: r={'ok':True,'audioId':'a','charsSpent':5}
        if db:
            with L: st['n']-=1
            if 'config' in p or b.get('dryRun'): print('%.1fs'%(time.time()-t0),p.split('/')[-1],'dry' if b.get('dryRun') else '',b.get('text',p),'max',st['max'],flush=True)
        o=json.dumps(r).encode(); s.send_response(200); s.send_header('content-type','application/json'); s.send_header('content-length',str(len(o))); s.end_headers(); s.wfile.write(o)
    do_GET=do_POST=go
print('ready',flush=True); ThreadingHTTPServer(('127.0.0.1',39479),H).serve_forever()
