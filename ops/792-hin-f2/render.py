# Calls the committed tools/audio/render.cjs once per unique role/text in slots.json.
# argv[1]: "dry" or "real"; appends to render-<mode>.jsonl, resumable (skips done keys).
# real mode only renders texts whose dry answer was would-render or library, and stops at the char budget.
import json,subprocess,sys,os
mode=sys.argv[1]; D='ops/792-hin-f2'; out=f'{D}/render-{mode}.jsonl'
budget=int(sys.argv[2]) if len(sys.argv)>2 else 0
done={(j['role'],j['text']) for j in map(json.loads,open(out))} if os.path.exists(out) else set()
spent=sum(j['res'].get('charsSpent',0) for j in map(json.loads,open(out))) if os.path.exists(out) else 0
todo=[]
for x in json.load(open(f'{D}/slots.json')):
  k=(x['role'],x['text'])
  if k not in done and k not in [(t['role'],t['text']) for t in todo]: todo.append(x)
if mode=='real':
  dry={(j['role'],j['text']):j['res'] for j in map(json.loads,open(f'{D}/render-dry.jsonl'))}
  todo=[x for x in todo if dry.get((x['role'],x['text']),{}).get('source') in ('would-render','library')]
for x in todo:
  if mode=='real' and spent+len(x['text'])>budget: print('BUDGET STOP',spent); break
  cmd=['node','tools/audio/render.cjs','--course','hin_for_eng','--role',x['role'],'--text',x['text'],'--purpose',f'kai #792 hin f2 {mode}']
  if mode=='dry': cmd.append('--dry-run')
  p=subprocess.run(cmd,capture_output=True,text=True,env=dict(os.environ,AGENT_ID='kai-792ax'))
  try: res=json.loads(p.stdout)
  except Exception: res={'error':(p.stdout+p.stderr)[-400:],'exit':p.returncode}
  if p.returncode==3: print('TRY LATER, stopping'); break
  spent+=res.get('charsSpent',0) or 0
  open(out,'a').write(json.dumps(dict(x,res=res),ensure_ascii=False)+'\n')
print('spent',spent)
