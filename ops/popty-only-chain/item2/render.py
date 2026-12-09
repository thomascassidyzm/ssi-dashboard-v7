# One real call per line through POST /api/audio/render (library first; no bulk dry runs — refused on live, 2026-11-05).
# EXISTS_IN_LANGUAGE = an existing clip of these words: play that one (read its url; bucket is public). Any other refusal stops the run.
import json,sys,urllib.request
C=json.load(open('content.json'))
try: A=json.load(open('audio.json'))
except Exception: A={}
H={'Content-Type':'application/json','x-agent-id':'cs-584-lookahead'}
def post(b):
  r=urllib.request.Request('http://localhost:3470/api/audio/render',data=json.dumps(b).encode(),headers=H)
  try: return json.load(urllib.request.urlopen(r,timeout=180))
  except urllib.error.HTTPError as e: return {'ok':False,'status':e.code,'body':e.read().decode()}
for c,seeds in C.items():
  code=f'eng_v5_for_{c}'
  for s in seeds:
    for l in s['legos']:
      items=[(l['t'],l['k'])]+[(p['t'],p['k']) for p in l['ph'] if p['r']!='C']
      if l is s['legos'][-1]: items.append((s['t'],s['k']))
      for t,k in items:
        for role,text in (('target1',t),('known',k)):
          key=f'{code}|{role}|{text}'
          if key in A: continue
          res=post(dict(courseCode=code,role=role,text=text,legoId=l['id'],purpose='zho/ita first-30 look-ahead (cs #584)'))
          if res.get('ok') and res.get('s3Key'): A[key]='https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/'+res['s3Key']
          elif 'EXISTS_IN_LANGUAGE' in str(res.get('body','')):
            ex=json.loads(res['body'])['existing'][0]
            A[key]=json.load(urllib.request.urlopen(f"http://localhost:3470/api/production/{ex['courseCode']}/audio/{ex['audioId']}/url"))['url'].split('?')[0]
          elif res.get('status')==409:
            A[key]=None; print('REFUSED (line left silent)',key,str(res.get('body'))[:160],flush=True)
          else:
            print('STOPPED',key,str(res)[:400],flush=True); json.dump(A,open('audio.json','w'),ensure_ascii=False); sys.exit(2)
          json.dump(A,open('audio.json','w'),ensure_ascii=False)
print('done',len(A))
