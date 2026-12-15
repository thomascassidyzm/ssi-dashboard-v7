# Renders each plan.json intro once via tools/audio/render.cjs (presentation, course voice; --lego binds after the clip exists).
# Stops on any refusal code; never retries. Results to render.jsonl.
import json,subprocess,os,time
S='ops/810-hin-intros'; out=f'{S}/render.jsonl'
done={json.loads(l)['lego'] for l in open(out)} if os.path.exists(out) else set()
for p in json.load(open(f'{S}/plan.json')):
  if p['lego'] in done or not p['text']: continue
  r=subprocess.run(['node','tools/audio/render.cjs','--course','hin_for_eng','--role','presentation','--lego',p['lego'],'--text',p['text'],'--purpose','kai #810·AX f1 intro off Azure Sonia'],capture_output=True,text=True,env=dict(os.environ,AGENT_ID='kai-810ax'))
  try: res=json.loads(r.stdout)
  except Exception: res={'ok':False,'error':(r.stdout+r.stderr)[-400:],'exit':r.returncode}
  open(out,'a').write(json.dumps(dict(lego=p['lego'],text=p['text'],old_audio=p['old_audio'],res=res),ensure_ascii=False)+'\n')
  if not res.get('ok'): print('STOP',p['lego'],res.get('code')); break
  time.sleep(1)
print('done')
