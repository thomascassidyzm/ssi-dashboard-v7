import json,re,collections,sys
d=json.load(open(sys.argv[1]))
W=lambda s: re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)?",(s or '').lower())
P=lambda s:' '.join(W(s))
seeds={s['seed_number']:s for s in d['seeds']}
rows=collections.defaultdict(list)
for p in d['phrases']: rows[(p['seed_number'],p['lego_index'])].append(p)
print('seeds',len(seeds),'legos',len(d['legos']),'phrases',len(d['phrases']),'max lego seed',max(l['seed_number'] for l in d['legos']),'intros',len(d.get('intros',[])))
print('released?',collections.Counter(s.get('status') for s in d['seeds']))
ls=sorted(set(l['seed_number'] for l in d['legos'])); print('seeds with legos',len(ls), 'missing<=300',[s for s in range(1,301) if s not in ls][:80])
for l in d['legos']:
  if l['is_new'] and not rows[(l['seed_number'],l['lego_index'])]: print('NOROWS',l['lego_id'],l['known_text'],'=',l['target_text'])
for l in d['legos']:
  k=l['known_text']
  if re.search(r'\b(yest|sg|pl|fem|masc|m|f|inf|perf|impf|prog|cond|subj|obj|formal|informal)\b|[-/()+]',k): print('TAG',l['lego_id'],l['is_new'],repr(k),'=',l['target_text'],'rows',len(rows[(l['seed_number'],l['lego_index'])]))
for l in d['legos']:
  s=seeds[l['seed_number']]
  if l['is_new'] and P(l['target_text']) not in P(s['target_text']): print('NOTINSEED_T',l['lego_id'],l['known_text'],'=',l['target_text'],'| seed:',s['known_text'],'|',s['target_text'],'| rows',len(rows[(l['seed_number'],l['lego_index'])]))
for l in d['legos']:
  s=seeds[l['seed_number']]
  if l['is_new'] and P(l['known_text']) not in P(s['known_text']): print('NOTINSEED_K',l['lego_id'],l['known_text'],'=',l['target_text'],'| seed:',s['known_text'],'|',s['target_text'],'| rows',len(rows[(l['seed_number'],l['lego_index'])]))
for k,rs in rows.items():
  seen={}
  for p in sorted(rs,key=lambda p:p['position']):
    key=(P(p['known_text']),P(p['target_text']))
    if key in seen: print('DUP',k,p['id'],p['position'],'=',seen[key],p['known_text'],'|',p['target_text'],'audio',bool(p['known_audio_id']))
    else: seen[key]=p['position']
for p in d['phrases']:
  k,t=p['known_text'].strip(),p['target_text'].strip()
  if k.endswith('?')!=t.endswith('?') and (k.endswith('?') or t.endswith('?')): print('QMARK',p['id'],p['seed_number'],k,'|',t)
alltg=collections.defaultdict(set)
for p in d['phrases']: alltg[p['seed_number']].add(P(p['target_text']))
np_=[s for s in ls if s<=300 and P(seeds[s]['target_text']) not in alltg[s]]
print('SEEDNOTPLAYED',len(np_),np_)
# ZUT: same known LEGO two targets
kn=collections.defaultdict(set)
for l in d['legos']:
  if l['is_new']: kn[P(l['known_text'])].add((l['target_text'],l['lego_id']))
for k,v in kn.items():
  if len({P(t) for t,_ in v})>1: print('ZUT',k,sorted(v,key=lambda x:x[1]))
# untaught target tokens
first={}
for l in sorted(d['legos'],key=lambda l:(l['seed_number'],l['lego_index'])):
  ws=set(W(l['target_text']))
  for c in (l.get('components') or []): ws|=set(W(c.get('target','')))
  for w in ws: first.setdefault(w,(l['seed_number'],l['lego_index']))
ut=collections.defaultdict(list)
for p in d['phrases']:
  for w in set(W(p['target_text'])):
    f=first.get(w,(9999,0))
    if (p['seed_number'],p['lego_index'])<f: ut[w].append(p)
print('UNTAUGHT tokens',len(ut),'rows',sum(len(v) for v in ut.values()))
for w,v in sorted(ut.items(),key=lambda x:-len(x[1]))[:60]:
  f=first.get(w,(9999,0)); fs=min([s for s in seeds if w in W(seeds[s]['target_text'])] or [None])
  print(f'  UT {w}: rows {len(v)}, first LEGO S{f[0]}, first seed sentence {fs}; e.g.',[(p['seed_number'],p['known_text'],p['target_text']) for p in v[:2]])
