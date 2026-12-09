# Reads eng_v5_for_{zho,ita} seeds 1-30 through Popty's read routes (baskets + learning-journey for B/U roles).
import json,re,urllib.request
G=lambda u: json.load(urllib.request.urlopen('http://localhost:3470'+u,timeout=120))
out={}
for c in ['zho','ita']:
  d=G(f'/api/production/eng_v5_for_{c}/learning-journey?maxLegos=100')
  role={}
  for i in d['allItems']:
    p=i.get('phrase_id')
    if p: role[(re.search(r'(S\d+L\d+)',p).group(1),i['known_text'],i['target_text'])]=re.search(r'L\d\d([A-Z])',p).group(1)
  seeds=[]
  for n in range(1,31):
    b=G(f'/api/production/eng_v5_for_{c}/seed/S{n:04d}/baskets')
    legos=[dict(id=lid,type=x['type'],new=x['is_new'],k=x['lego']['known'],t=x['lego']['target'],
      ph=[dict(k=p['known'],t=p['target'],r=role.get((lid,p['known'],p['target']),'C')) for p in x['practice_phrases']]) for lid,x in b['baskets'].items()]
    seeds.append(dict(n=n,k=b['seed_pair']['known'],t=b['seed_pair']['target'],legos=legos))
  out[c]=seeds
json.dump(out,open('content.json','w'),ensure_ascii=False)
