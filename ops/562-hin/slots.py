import json,glob,collections
S=[];lost=0
for f in sorted(glob.glob('dry-??.json')):
  b=f[4:6]
  for r in json.load(open(f))['results']:
    a=r.get('after');bf=r.get('before') or {}
    if not a or r['op'].startswith('tiles') or r['op'].endswith('delete'): continue
    ins=r['op'].endswith('insert')
    for role in('known','target1','target2'):
      c=role+'_audio_id'
      if a.get(c): continue
      if bf.get(c) or ins: S.append(dict(batch=b,op=r['op'],key=r['key'],role=role,text=a['known_text'] if role=='known' else a['target_text'],en=a['known_text'],pr=a.get('phrase_role'),had=bool(bf.get(c))))
    if r['op'].startswith('lego') and not a.get('presentation_audio_id') and (bf.get('presentation_audio_id') or ins): S.append(dict(batch=b,op=r['op'],key=r['key'],role='presentation',text=f"The Hindi for: '{a['known_text']}', is:",en=a['known_text'],pr=None,had=True))
json.dump(S,open('slots.json','w'),ensure_ascii=False,indent=0)
u={(s['role'],s['text']) for s in S};print(len(S),len(u),collections.Counter(s['role'] for s in S),sum(len(t) for _,t in u),collections.Counter((s['op'],s['pr']) for s in S))
print([s for s in S if s['op']!='phrase.update'][:3])
L=json.load(open('live.json'))['phrases']
print('component rows voiced now',collections.Counter(bool(p['known_audio_id']) for p in L if p['phrase_role']=='component'))
lk={(o['phrase_id'],o['slot']) for o in json.load(open('batches/links.json'))['ops']}
isC=lambda s:s['op']=='phrase.insert' and s['key']['id'].split(':')[1][8]=='C'
R=[s for s in S if not isC(s) and (s['key'].get('id') or s['key'].get('phrase_id'),s['role']) not in lk]
json.dump(R,open('render-slots.json','w'),ensure_ascii=False,indent=0)
u={(s['role'],s['text']) for s in R};print('to render',len(R),len(u),collections.Counter(r for r,_ in u),sum(len(t) for _,t in u),'silent non-had',[s['key'] for s in S if not s['had'] and s['op']!='phrase.insert'][:5])
v=collections.defaultdict(list)
for p in L:
  if p['phrase_role']!='component': v[p['id'].split(':')[1][:8]].append(bool(p['target1_audio_id']))
sk=[s for s in R if not s['had'] and s['op']=='phrase.insert' and not any(v[s['key']['id'].split(':')[1][:8]])]
print('new rows in wholly silent baskets',sorted({s['key']['id'] for s in sk}),sum(len(s['text']) for s in sk))
print('new rows to voice',sorted({s['key']['id'][12:]  for s in R if s['op']=='phrase.insert'}))
R=[s for s in R if s not in sk or s['key'].get('id','')[12:20]=='S0063L05']
json.dump(R,open('render-slots.json','w'),ensure_ascii=False,indent=0)
u={(s['role'],s['text']) for s in R};print('final to render',len(u),sum(len(t) for _,t in u))
