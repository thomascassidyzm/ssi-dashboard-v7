# Kai's 3-writer hard rule: each batch waits for slot.py (gate not red, <3 other SSi writers, no Popty drain),
# dry-runs, and applies only if the dry run is clean; any error stops the run for a human look.
import json,subprocess,time,sys
DEADLINE=time.time()+3*3600
def drain(): return 'DRAINING' in subprocess.run(['node','../../tools/deploy/restart-hold.cjs','status'],capture_output=True,text=True).stdout
def slot():
  while True:
    r=subprocess.run(['python3','slot.py'],capture_output=True,text=True)
    if r.returncode==0 and not drain(): print('slot',r.stdout.strip(),flush=True); return
    if time.time()>DEADLINE: print('SLOT TIMEOUT',r.stdout.strip()[:200],flush=True); sys.exit(3)
    time.sleep(90)
def post(f):
  r=subprocess.run(['node','../../tools/agent-admin/call.cjs','--key','kai','--agent','kai-926','POST','/api/admin/course-edit/ita_for_eng/edit-batch','--body-file',f],capture_output=True,text=True)
  try: return json.loads(r.stdout)
  except Exception: return {'error':(r.stdout+r.stderr)[-300:]}
for k in sys.argv[1:]:
  for attempt in range(6):
    slot(); d=post('b-%s.json'%k); json.dump(d,open('b-%s.dry.json'%k,'w'),ensure_ascii=False)
    if 'restarting' in json.dumps(d).lower(): time.sleep(150); continue
    break
  if not d.get('ok'): print('DRYFAIL',k,json.dumps(d)[:400],flush=True); sys.exit(2)
  b=json.load(open('b-%s.json'%k)); b['apply']=True; json.dump(b,open('b-%s.apply.json'%k,'w'),ensure_ascii=False)
  for attempt in range(6):
    slot(); d=post('b-%s.apply.json'%k); json.dump(d,open('b-%s.applied.json'%k,'w'),ensure_ascii=False)
    if 'restarting' in json.dumps(d).lower(): time.sleep(150); continue
    break
  print('APPLIED' if d.get('applied') else 'APPLYFAIL',k,d.get('event_id'),(d.get('error') or '')[:300],flush=True)
  if not d.get('applied'): sys.exit(2)
