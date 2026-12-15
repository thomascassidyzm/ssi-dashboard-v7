# Real renders for the f2 texts the dry run could not price (BULK_DRY_RUN_ON_LIVE), shortest first, stopping at argv[1] chars.
# Library hits cost 0; a refusal is recorded and never retried.
import json,subprocess,sys,os
D='ops/801-hin-f2-audio'; out=f'{D}/render-rest.jsonl'; budget=int(sys.argv[1])
rows=[json.loads(l) for l in open(f'{D}/render-dry.jsonl')]
todo=[{'role':j['role'],'text':j['text']} for j in rows if j['res'].get('code')=='BULK_DRY_RUN_ON_LIVE']
done={(j['role'],j['text']) for j in map(json.loads,open(out))} if os.path.exists(out) else set()
spent=sum(json.loads(l)['res'].get('charsSpent') or 0 for l in open(out)) if os.path.exists(out) else 0
for x in sorted(todo,key=lambda x:len(x['text'])):
  if (x['role'],x['text']) in done: continue
  if spent+len(x['text'])>budget: print('BUDGET STOP',spent); break
  p=subprocess.run(['node','tools/audio/render.cjs','--course','hin_for_eng','--role',x['role'],'--text',x['text'],'--purpose','kai #801 hin f2 real'],capture_output=True,text=True,env=dict(os.environ,AGENT_ID='kai-801ax'))
  try: res=json.loads(p.stdout)
  except Exception: res={'error':(p.stdout+p.stderr)[-400:],'exit':p.returncode}
  spent+=res.get('charsSpent') or 0
  open(out,'a').write(json.dumps(dict(x,res=res),ensure_ascii=False)+'\n')
  if p.returncode==3 or res.get('code') in ('DAILY_TOTAL_CAP','REPEAT','POPTY_RESTARTING'): print('STOP',res.get('code')); break
print('spent',spent)
