# run.py <batch>: health check -> clips made first -> text applied -> its links -> leftover slots asked again. Stops on anything unexpected.
import json,subprocess,sys,re,time,datetime
b=sys.argv[1];R='../..';now=lambda:datetime.datetime.now(datetime.UTC).strftime('%H:%M:%SZ')
sh=lambda c:subprocess.run(c,capture_output=True,text=True,cwd=R)
def health(floor):
  m=json.loads(sh(['node','-e','console.log(JSON.stringify(require("./services/shared/db-memory-floor.cjs").dbFreeMemory()))']).stdout)
  g=json.loads(sh(['curl','-s','localhost:3470/health']).stdout)['dbLoadGate']
  print(now(),'free',m,'gate',g['level'],'learners',g['signal'].get('learnerActive'),flush=True)
  if not m or m.get('freeMB') is None or m['freeMB']<floor or g['level']=='red': print('STOP: memory/gate');sys.exit(4)
  if now()>'22:35': print('STOP: window');sys.exit(4)
def send(ops,name):
  json.dump({'ops':ops,'apply':True},open(f'{name}-body.json','w'),ensure_ascii=False)
  with open(f'{name}.json','w') as fh: p=subprocess.run(['node','tools/agent-admin/call.cjs','--key','kai','--agent','kai-562','POST','/api/admin/course-edit/hin_for_eng/edit-batch','--body-file',f'scripts/562/{name}-body.json'],stdout=fh,stderr=subprocess.PIPE,text=True,cwd=R)
  p.stdout=open(f'{name}.json').read()
  try: r=json.loads(p.stdout)
  except Exception: r={}
  if not r.get('applied'): print('STOP',name,p.stdout[:800],p.stderr[-500:]);sys.exit(5)
  print(now(),name,'event',r['event_id'],'undo',r['undo_file'],'ops',len(ops),flush=True)
  return r
def ask(mode):
  p=subprocess.run(['python3','render.py',mode,b],capture_output=True,text=True);print(now(),p.stdout.strip(),p.stderr[-300:],flush=True)
  if p.returncode: sys.exit(6)
  return 'REFUSED' in p.stdout
if sys.argv[2:]!=['resume']:
  health(1200 if b=='01' else 1000)
  if ask('pre'): print('STOP: a render was refused, text not applied');sys.exit(6)
  if len(sys.argv)>2: sys.exit(0)
  health(1000)
  r=send(json.load(open(f'batches/batch-{b}.json'))['ops'],f'result-{b}')
else: r=json.load(open(f'result-{b}.json'))
ids={x['key'].get('id') for x in r['results']}
L=[o for o in json.load(open('batches/links.json'))['ops'] if o['phrase_id'] in ids]
if L: send(L,f'links-{b}')
lk={(o['phrase_id'],o['slot']) for o in L}
after={}
for x in r['results']:
  if x.get('after'): after[json.dumps(x['key'],sort_keys=True)]=x['after']
N=[]
for s in json.load(open('render-slots.json')):
  if s['batch']!=b: continue
  a=after.get(json.dumps(s['key'],sort_keys=True))
  if not a and s['op'].endswith('insert'): a={}
  if a is None: print('no after for',s['key'])
  if not (a or {}).get(s['role']+'_audio_id'): N.append(s)
json.dump(N,open(f'need-{b}.json','w'),ensure_ascii=False)
print('slots still empty after the text change',len(N))
ask('post');health(1000)
