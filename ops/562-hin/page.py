# page.py: listening page. One item per changed row or LEGO that got at least one new clip: (intro) English, female Hindi, male Hindi joined into one file for listening only.
import json,subprocess,os,sys,concurrent.futures as cf
TOK=os.environ['CS_TOK'];CONV='9fd66356-104f-4682-93db-dec18312c2b8'
rd=lambda f:[json.loads(l) for l in open(f)]
X=rd('render-pre.jsonl')+rd('render-post.jsonl')
C={(j['role'],j['text']):j['res']['audioId'] for j in X};new={j['res']['audioId'] for j in X if j['res']['source']!='library'}
live=json.load(open('live-after.json'));old=json.load(open('live.json'));T={}
for s in live['seeds']:
  T['S%04d-seed'%s['seed_number']]=s
  for l in s['legos']:
    T['S%04dL%02d'%(l['seed_number'],l['lego_index'])]=l
    for p in l['basket_phrases']: T[p['id']]=p
OK={p['id']:p for p in old['phrases']};OK.update({'S%04d-seed'%x['seed_number']:x for x in old['seeds']});OK.update({l['lego_id']:l for l in old['legos']})
for i in('S0514L01','S0515L02'): print(i,'before',{k:v for k,v in OK[i].items() if 'audio' in k})
rows=[];cov=set()
for i,r in sorted(T.items(),key=lambda x:x[0].split(':')[-1]):
  ids=[r.get(a) for a in('presentation_audio_id','known_audio_id','target1_audio_id','target2_audio_id')]
  pick=[x for x in ids if x]
  low={n.lower() for n in new}
  fresh={x.lower() for x in pick if x.lower() in low}
  if fresh-cov: cov|=fresh;rows.append((i,r,pick,len(fresh)))
print('rows',len(rows),'new clips covered',len(cov),'of',len(new))
if len(sys.argv)<2: sys.exit()
def one(x):
  i,r,pick,n=x;fn='clips/'+i.split(':')[-1]+'.mp3'
  led=fn+'.url'
  if os.path.exists(led): return open(led).read()
  fs=[]
  for a in pick:
    f=f'clips/{a}.mp3'
    if not os.path.exists(f):
      u=json.loads(subprocess.run(['curl','-s','-H','x-agent-id: kai-562bd',f'localhost:3470/api/production/hin_for_eng/audio/{a}/url'],capture_output=True,text=True).stdout)['url']
      subprocess.run(['curl','-sf','-o',f,u],check=True)
    fs.append(f)
  flt=''.join(f'[{k}:a]aresample=44100,aformat=channel_layouts=mono,apad=pad_dur=0.5[a{k}];' for k in range(len(fs)))+''.join(f'[a{k}]' for k in range(len(fs)))+f'concat=n={len(fs)}:v=0:a=1[o]'
  subprocess.run(['ffmpeg','-loglevel','error','-y',*sum([['-i',f] for f in fs],[]),'-filter_complex',flt,'-map','[o]',fn],check=True)
  j=json.loads(subprocess.run(['curl','-s','-X','POST','localhost:4317/api/publish-doc','-H','Content-Type: application/json','-H','@-','-d',json.dumps(dict(file=os.path.abspath(fn),title='hin 562 '+i.split(':')[-1],conv_id=CONV,internal=True))],input='x-cs-conv: '+TOK,capture_output=True,text=True).stdout)
  import re
  u=re.search(r'/d/[0-9a-f]{8}',j['url'])[0]+'/file';open(led,'w').write(u);return u
with cf.ThreadPoolExecutor(4) as ex: U=list(ex.map(one,rows))
items=[]
for k,((i,r,pick,n),u) in enumerate(zip(rows,U)):
  o=OK.get(i);was=f"Was: {o['known_text']} = {o['target_text']}" if o else 'New row'
  items.append(dict(id=str(k+1),source=f"{i.split(':')[-1]}\n{was}",proposed=f"{r['known_text']}\n{r['target_text']}",note=('Plays intro, English, female Hindi, male Hindi.' if len(pick)==4 else 'Plays English, female Hindi, male Hindi.')+(' Accept = all sound right. Reject = say which one is wrong.' if k==0 else ''),audio=u))
json.dump(dict(title=f'Hindi for English: {len(items)} changed lines to hear (26 Dec)',conv_id=CONV,items=items),open('page.json','w'),ensure_ascii=False)
print(subprocess.run(['curl','-s','-X','POST','localhost:4317/api/review-page','-H','Content-Type: application/json','-H','@-','-d','@page.json'],input='x-cs-conv: '+TOK,capture_output=True,text=True).stdout[:600])
