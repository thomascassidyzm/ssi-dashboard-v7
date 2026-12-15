# Renders f1's 16 EXISTS_IN_LANGUAGE-refused texts (30 silent slots, #785·AX) in the cast voice under Kai's approval
# (Kai's yes 2026-12-15 via Kai's Watson). One call each through the committed tools/audio/render.cjs; resumable; budget stop.
import json,subprocess,sys,os
D='ops/801-hin-f2-audio'; out=sys.argv[3] if len(sys.argv)>3 else f'{D}/f1-fill.jsonl'; budget=int(sys.argv[1])
done={(j['role'],j['text']) for j in map(json.loads,open(out))} if os.path.exists(out) else set()
spent=0
for x in json.load(open(sys.argv[2] if len(sys.argv)>2 else f'{D}/f1-refused.json')):
  if (x['role'],x['text']) in done: continue
  if spent+len(x['text'])>budget: print('BUDGET STOP',spent); break
  cmd=['node','tools/audio/render.cjs','--course','hin_for_eng','--role',x['role'],'--text',x['text'],
       '--approval','kai:2026-12-15:hin_for_eng f1+f2 slots already recorded in other voices, cast voice (Kai yes, #801)','--purpose','kai #801 hin f1 silent-slot fill']
  p=subprocess.run(cmd,capture_output=True,text=True,env=dict(os.environ,AGENT_ID='kai-801ax'))
  try: res=json.loads(p.stdout)
  except Exception: res={'error':(p.stdout+p.stderr)[-400:],'exit':p.returncode}
  spent+=res.get('charsSpent',0) or 0
  open(out,'a').write(json.dumps(dict(x,res=res),ensure_ascii=False)+'\n')
  if p.returncode==3: print('TRY LATER, stopping'); break
print('spent',spent)
