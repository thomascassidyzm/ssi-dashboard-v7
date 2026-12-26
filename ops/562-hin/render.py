# render.py dry|pre|post <batch|all>. Asks the committed tools/audio/render.cjs once per unique role+text. Resumable; char budget over all real calls.
import json,subprocess,sys,os,time
mode,b=sys.argv[1:3];CAP=13000;ROOT='../..';out=f'render-{mode}.jsonl'
rd=lambda f:[json.loads(l) for l in open(f)] if os.path.exists(f) else []
spent=sum((j['res'].get('charsSpent') or 0) for f in('render-pre.jsonl','render-post.jsonl') for j in rd(f))
if mode=='post': X=json.load(open(f'need-{b}.json'))
else:
  X=[s for s in json.load(open('render-slots.json')) if b in('all',s['batch']) and (mode=='dry' or s['role']!='presentation')]
done={(j['role'],j['text']) for j in rd(out)} if mode!='post' else set()
bad=0;t0=time.time()
for x in X:
  k=(x['role'],x['text'])
  if k in done: continue
  done.add(k)
  if mode!='dry' and spent+len(x['text'])>CAP: print('BUDGET STOP',spent);sys.exit(3)
  cmd=['node','tools/audio/render.cjs','--course','hin_for_eng','--role',x['role'],'--text',x['text'],'--purpose','kai #562 Hindi approved fix families','--job','#562']
  if x['role'].startswith('target'): cmd+=['--known',x['en']]
  if x['role']=='presentation': cmd+=['--lego','S%04dL%02d'%(x['key']['seed_number'],x['key']['lego_index']) if 'seed_number' in x['key'] else x['key']['lego_id']]
  if mode=='dry': cmd.append('--dry-run')
  p=subprocess.run(cmd,capture_output=True,text=True,cwd=ROOT,env=dict(os.environ,AGENT_ID='kai-562bd'))
  if p.returncode==3: print('TRY LATER',p.stdout[-300:],p.stderr[-300:]);sys.exit(3)
  try: res=json.loads(p.stdout)
  except Exception: res={'error':(p.stdout+p.stderr)[-500:]}
  res['exit']=p.returncode;spent+=(res.get('charsSpent') or 0) if mode!='dry' else 0
  open(out,'a').write(json.dumps(dict(x,res=res),ensure_ascii=False)+'\n')
  if p.returncode: bad+=1;print('REFUSED',k,json.dumps(res,ensure_ascii=False)[:300])
print(mode,b,'asked',len(done),'refused',bad,'spent so far',spent,'secs',round(time.time()-t0))
