import json,re,collections,sys
course,lang=sys.argv[1],sys.argv[2]
d=json.load(open(f'{course}_full.json'))
W=lambda s: re.findall(r"[^\W\d_]+",(s or '').lower())
P=lambda s:' '.join(W(s))
seeds={s['seed_number']:s for s in d['seeds']}
Lg={l['lego_id']:l for l in d['legos']}
rows=collections.defaultdict(list)
for p in d['phrases']: rows[f"S{p['seed_number']:04d}L{p['lego_index']:02d}"].append(p)
ph={}
for p in d['phrases']: ph[p['id']]=p; ph[p['id'].split(':')[-1]]=p
nv=lambda p: sum(1 for k in ('target1_audio_id','target2_audio_id') if p.get(k))
intro={i['lego_id']:i for i in d['intros']}
kn=collections.defaultdict(set)
for l in d['legos']: kn[l['known_text'].strip().lower()].add((l['lego_id'],P(l['target_text'])))
out=[]
for line in open(f'dec_{course}.tsv'):
  if line.startswith('#') or not line.strip(): continue
  f=(line.rstrip('\n').split('\t')+['']*6)[:6]
  item,act,a,b,c,why=f
  rec=dict(item=item,act=act,a=a,b=b,c=c,why=why,rows=0,chars=0,cur='',ids=[])
  if act=='R':
    l=Lg[a]; oldK,oldT=l['known_text'].strip(),l['target_text']; rec['cur']=f"{oldK} = {oldT}"; rec['seed']=l['seed_number']
    newK=b or oldK; newT=c or oldT
    for p in rows[a]:
      kchg=p['known_text'].strip().lower()==oldK.lower() and newK!=oldK
      tchg=P(p['target_text'])==P(oldT) and P(newT)!=P(oldT)
      if kchg or tchg:
        rec['rows']+=1
        if l['seed_number']<=300: rec['chars']+=(len(newK) if kchg and p.get('known_audio_id') else 0)+(len(newT)*nv(p) if tchg else 0)
    it=intro.get(a)
    if newK!=oldK and it and it.get('audio_id'):
      nt=it['text'].replace("'"+oldK+"'","'"+newK+"'"); rec['intro']=nt; rec['rows']+=1
      if l['seed_number']<=300: rec['chars']+=len(nt)
    clash=[x for x in kn.get(newK.lower(),()) if x[0]!=a and x[1]!=P(newT)]
    if clash: print('ZUT-CLASH',a,newK,'=',newT,clash)
  elif act in('M','D','MV'):
    l=Lg[a]; rec['cur']=f"{l['known_text']} = {l['target_text']}"; rec['seed']=l['seed_number']; rec['rows']=len(rows[a])
  elif act=='X':
    p=ph[a]; rec['cur']=f"{p['known_text']} = {p['target_text']}"; rec['seed']=p['seed_number']; rec['rows']=1
  elif act=='EK':
    p=ph[a]; rec['cur']=f"{p['known_text']} = {p['target_text']}"; rec['seed']=p['seed_number']; rec['rows']=1
    rec['chars']=len(b) if p.get('known_audio_id') and p['seed_number']<=300 else 0
  elif act=='ET':
    p=ph[a]; rec['cur']=f"{p['known_text']} = {p['target_text']}"; rec['seed']=p['seed_number']; rec['rows']=1
    rec['chars']=len(b)*nv(p) if p['seed_number']<=300 else 0
  elif act=='KT':
    done={(x['a'],Lg[x['a']]['known_text'].strip().lower()) for x in out if x['act']=='R' and x['b']}
    rs=[p for p in d['phrases'] if re.search(r'\b'+a+r'\b',p['known_text']) and (f"S{p['seed_number']:04d}L{p['lego_index']:02d}",p['known_text'].strip().lower()) not in done]
    rec['seed']=min(p['seed_number'] for p in rs) if rs else 0; rec['rows']=len(rs); rec['ids']=[p['id'].split(':')[-1] for p in rs]
    rec['cur']='; '.join(p['known_text'] for p in rs)
    rec['chars']=sum(len(re.sub(r'\b'+a+r'\b',b,p['known_text'])) for p in rs if p.get('known_audio_id') and p['seed_number']<=300)
  elif act=='SK':
    s=seeds[int(a)]; rec['cur']=f"{s['known_text']} = {s['target_text']}"; rec['seed']=int(a); rec['rows']=1
    rec['chars']=len(b) if s.get('known_audio_id') else 0
  elif act=='N':
    rec['seed']=int(a); rec['rows']=2; rec['chars']=len(b)+2*len(c)+len(f"The {lang} for: '{b}', is:")
  out.append(rec)
json.dump(out,open(f'calc_{course}.json','w'),ensure_ascii=False,indent=0)
g=collections.defaultdict(lambda:[0,0,0])
for r in out: g[r['item']][0]+=1; g[r['item']][1]+=r['rows']; g[r['item']][2]+=r['chars']
for k,v in g.items(): print(k,v)
print('TOTAL',[sum(v[i] for v in g.values()) for i in range(3)])
