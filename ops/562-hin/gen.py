exec(open('rom.py').read().split("if __name__")[0]); import json
LS=json.load(open('live_seeds.json'))
PI={sid(p):p for p in D['phrases']}
LI=dict(L)
F={}; ops=[]; fam=None
def V(p): return aud(p)
def add(kind,i,ok,ot,nk,nt,a,**k): ops.append(dict(f=fam,k=kind,id=i,ok=ok,ot=ot,nk=nk,nt=nt,a=a,**k))
cnt={}
for ln in open('spec.txt'):
  ln=ln.rstrip('\n')
  if not ln: continue
  if re.match(r'F\d\w?$',ln): fam=ln; continue
  c,_,r=ln.partition(' '); q=r.split('|')
  if c=='U' or c=='Q':
    p=PI[q[0]]; 
    if c=='Q': q=[q[0],'',p['target_text'].rstrip('।')+'?']
    add('reword',q[0],p['known_text'],p['target_text'],q[1] or p['known_text'],q[2] or p['target_text'],V(p))
  elif c in 'GO':
    l=LI[q[0]]; add('LEGO relabel' if c=='G' else 'LEGO relabel, new flag off',q[0],l['known_text'],l['target_text'],q[1],q[2],V(l),comp=q[3],intro=c=='G')
    old=set()
    if c=='O': pass
  elif c=='N': add('new LEGO',q[0],'','',q[1],q[2],'xxx',comp=q[3],intro=True)
  elif c=='I': add('new row',q[0],'','',q[1],q[2],'xxx' if int(q[0][1:5])<301 else '---')
  elif c=='D': p=PI[q[0]]; add('delete',q[0],p['known_text'],p['target_text'],'','',V(p),why=q[1])
  elif c=='X':
    l=LI[q[0]]; add('LEGO delete',q[0],l['known_text'],l['target_text'],'','',V(l),why=q[1])
    for p in R[q[0]]: add('delete',sid(p),p['known_text'],p['target_text'],'','',V(p),why=q[1])
  elif c=='A': p=PI[q[0]]; s=S[int(q[1])]; add('row takes seed sentence, seed clips',q[0],p['known_text'],p['target_text'],s['known_text'].rstrip('.'),s['target_text'],'reuse')
  elif c=='R': l=LI[q[1]]; add('new row, LEGO clips',q[0],'','',l['known_text'],l['target_text'],'reuse')
  elif c=='K':
    n,l=r.split(); s=S[int(n)]; add('new row, seed clips',l+'U+',"","",s['known_text'].rstrip('.'),s['target_text'],'reuse')
  elif c=='S': s=S[int(q[0])]; add('seed sentence','seed '+q[0],s['known_text'],s['target_text'],q[1] or s['known_text'],q[2] or s['target_text'],V(s))
  elif c=='Z':
    for p in R[q[0]]:
      t=re.sub(r' ?ही$| ही(?= )','',p['target_text'])
      if p['target_text']=='ही': add('delete',sid(p),p['known_text'],p['target_text'],'','',V(p),why='component ही goes')
      elif t!=p['target_text']: add('reword',sid(p),p['known_text'],p['target_text'],p['known_text'],t,V(p))
  elif c=='E':
    for p in R[q[0]]:
      if q[1] in p['known_text']: add('reword',sid(p),p['known_text'],p['target_text'],p['known_text'].replace(q[1],q[2]).replace('an possible','a possible'),p['target_text'],V(p))
  elif c=='T':
    done={o['id'] for o in ops}
    for l,rs in R.items():
      g=collections.defaultdict(list)
      for p in rs: g[(N(p['known_text']),N(p['target_text']))].append(p)
      for v in g.values():
        if len(v)>1 and not sid(v[0]).startswith(('S0053L03','S0090L04')):
          p=v[-1]
          if sid(p) in done: print('TWIN already handled',sid(p),[sid(x) for x in v]); continue
          add('delete',sid(p),p['known_text'],p['target_text'],'','',V(p),why='twin of '+sid(v[0]))
# f3 follow-on: wonderful->great 301+, f5 301+
fam='F3'
RP=[('elderly','old'),('wonderful','great'),('is not sufficient',"isn't enough"),('sufficient','enough'),('approximately','about'),('regarding','about')]
for p in D['phrases']:
  if p['seed_number']<301 or p['phrase_role']=='component': continue
  k=p['known_text']
  for x,y in RP: k=k.replace(x,y)
  if k!=p['known_text']: add('reword',sid(p),p['known_text'],p['target_text'],k,p['target_text'],V(p),late=1)
fam='F5'
hd=[]
for p in D['phrases']:
  k=p['known_text'].strip().endswith('?');t=p['target_text'].strip().endswith('?')
  if k==t: continue
  i=sid(p)
  if p['seed_number']>300: add('reword',i,p['known_text'],p['target_text'],p['known_text']+('' if k else '?'),p['target_text'].rstrip('।')+('' if t else '?') if not t else p['target_text'],V(p))
  elif i not in {o['id'] for o in ops}: hd.append(i)
print('f5 left',len(hd),' '.join(hd))
# component rows
for o in list(ops):
  if o.get('comp') and o.get('intro'):
    fam=o['f']; have={(N(p['target_text'])) for p in R[o['id']] if p['phrase_role']=='component'}
    for c in o['comp'].split(';'):
      a,b=c.split('=')
      if N(b) not in have: add('new component row',o['id']+'C+','','',a,b,'xxx' if int(o['id'][1:5])<301 else '---')
# checks
ids=collections.Counter(o['id'] for o in ops if o['k']!='new row' and 'U+' not in o['id']); print('dup ops',[k for k,v in ids.items() if v>1])
FT={}
for l in sorted(L):
  for w in W(L[l]['target_text']): FT.setdefault(w,l)
for p in D['phrases']:
  if p['phrase_role']=='component':
    k=f"S{p['seed_number']:04d}L{p['lego_index']:02d}"
    for w in W(p['target_text']):
      if FT.get(w,'z')>k: FT[w]=k
for o in ops:
  if o['nt'] and o['nt']!=o['ot'] and not o['id'].startswith('seed'):
    k=o['id'][:8]; own=set(W(' '.join(x['nt'] for x in ops if x['id']==k)))
    late=[(w,FT.get(w)) for w in W(o['nt']) if FT.get(w,'z')>k and w not in own]
    if late: print('UNTAUGHT',o['id'],o['nt'],late)
    if '<<' in rom(o['nt']): print('ROM',o['id'],rom(o['nt']))
# ZUT after state
chg={o['id']:o for o in ops}
K=collections.defaultdict(lambda:collections.defaultdict(list))
def nk(x): return N(x)
for i,p in PI.items():
  if p['phrase_role']=='component': continue
  o=chg.get(i); 
  if o and o['k']=='delete': continue
  K[nk(o['nk'] if o else p['known_text'])][nk(o['nt'] if o else p['target_text'])].append(i)
for i,l in L.items():
  o=chg.get(i)
  if o and 'delete' in o['k'] or not l['is_new'] : continue
  K[nk(o['nk'] if o else l['known_text'])][nk(o['nt'] if o else l['target_text'])].append(i)
for o in ops:
  if o['k'].startswith('new') and 'component' not in o['k']: K[nk(o['nk'])][nk(o['nt'])].append(o['id']+'*')
for o in ops:
  if o['nk'] and 'component' not in o['k']:
    k=K[nk(o['nk'])]
    if len(k)>1 and not o['id'].startswith('seed') and not o.get('z'): print('ZUT',o['f'],o['id'],o['nk'],'=>',{a:b[:3] for a,b in k.items()})
# price
def price(o):
  if o['k'] in('delete','LEGO delete') or o['a']=='reuse': return 0,0,0
  a=o['a'];kn=len(o['nk']) if o['nk']!=o['ok'] and a[0]=='x' else 0
  t=len(o['nt'])*(a[1:].count('x')) if o['nt']!=o['ot'] else 0
  i=len(f"The Hindi for: '{o['nk']}', is said like this:") if o.get('intro') and int(o['id'][1:5])<301 else 0
  return kn,t,i
for o in ops: o['c']=price(o); o['r']=rom(o['nt']) if o['nt'] and o['nt']!=o['ot'] else ''
json.dump(ops,open('ops.json','w'),ensure_ascii=False,indent=1)
for f in dict.fromkeys(o['f'] for o in ops):
  x=[o for o in ops if o['f']==f]; print(f,len(x),dict(collections.Counter(o['k'] for o in x)),[sum(o['c'][j] for o in x) for j in(0,1,2)])
print('TOTAL',len(ops),[sum(o['c'][j] for o in ops) for j in(0,1,2)])
# seed rows lost
for s in S.values():
  if any(N(PI[i]['target_text'])==N(s['target_text']) for i in chg if i in PI and chg[i]['nt']!=PI[i]['target_text']): print('seed row touched',s['seed_number'],[i for i in chg if i in PI and N(PI[i]['target_text'])==N(s['target_text'])])
