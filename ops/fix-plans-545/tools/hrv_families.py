# Groups the chk2 findings for hrv_for_eng into families with counts and audio-character estimates (cs #718). Offline, dump file only.
import json,re,collections,sys
d=json.load(open(sys.argv[1]))
W=lambda s: re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)?",(s or '').lower()); P=lambda s:' '.join(W(s))
S={s['seed_number']:s for s in d['seeds']}
rows=collections.defaultdict(list)
for p in d['phrases']: rows[(p['seed_number'],p['lego_index'])].append(p)
L={l['lego_id']:l for l in d['legos']}
intro={i.get('lego_id'):i for i in d.get('intros',[])}
SYN=set('S0005L02 S0020L03 S0022L02 S0026L06 S0029L04 S0043L02 S0056L02 S0059L02 S0060L01 S0061L03 S0063L02 S0090L01 S0108L02 S0108L03 S0114L01 S0127L01 S0128L01 S0129L01 S0131L02 S0137L03 S0138L02 S0142L02 S0148L02 S0154L02 S0181L01 S0182L03 S0206L01 S0207L03 S0211L01 S0243L01 S0264L01 S0293L01 S0351L01 S0356L03 S0403L01 S0412L02 S0416L01 S0423L02 S0429L02 S0434L02 S0434L04 S0443L01 S0450L01 S0450L02 S0478L01 S0485L01 S0485L03 S0493L01 S0497L02 S0503L02 S0505L01 S0510L02 S0511L02 S0523L02 S0585L02 S0604L03 S0217L02 S0226L01 S0414L01 S0474L01 S0516L01 S0542L02 S0468L01 S0458L01 S0480L02 S0506L02 S0503L03 S0061L01 S0314L03 S0094L02 S0128L02 S0087L03 S0491L02 S0147L03'.split())
REFL=set('S0065L03 S0099L03 S0518L02'.split())
CLIT=set('S0071L04 S0173L01 S0223L01 S0233L03 S0290L01'.split())
C={"i'm":'i am',"it's":'it is',"that's":'that is',"he's":'he is',"she's":'she is',"you're":'you are',"we're":'we are',"they're":'they are',"i've":'i have',"i'll":'i will',"you'll":'you will',"he'll":'he will',"it'll":'it will',"don't":'do not',"didn't":'did not',"can't":'cannot',"won't":'will not',"isn't":'is not',"wasn't":'was not',"i'd":'i would',"we'd":'we would',"what's":'what is'}
X=lambda t:' '.join(C.get(w,w) for w in W(t))
fam=collections.defaultdict(list)
for l in d['legos']:
  s=S[l['seed_number']]
  if not l['is_new'] or P(l['known_text']) in P(s['known_text']): continue
  k=l['lego_id']; sw=set(W(s['known_text']))
  if k in SYN: f='K-SYN'
  elif k in REFL: f='K-REFL'
  elif k in CLIT: f='K-CLIT'
  elif X(l['known_text']) in X(s['known_text']): f='K-CONTR'
  elif W(l['known_text'])[0]=='to' and set(W(l['known_text'])[1:])<=sw: f='K-TO'
  else: f='K-FORM'
  fam[f].append(l)
def cost(ls):
  c=0;n=0;rk=0
  for l in ls:
    n+=len(rows[(l['seed_number'],l['lego_index'])])
    if l['seed_number']>300: continue
    g=len(l['known_text'])
    if l.get('known_audio_id'): c+=g
    if l.get('presentation_audio_id'): c+=len("The Croatian for '' is: ")+g   # intro says the gloss
    for p in rows[(l['seed_number'],l['lego_index'])]:
      if P(l['known_text']) in P(p['known_text']) and p.get('known_audio_id'): c+=len(p['known_text']); rk+=1
  return n,c,rk
out={}
for f,ls in sorted(fam.items()):
  n,c,rk=cost(ls)
  out[f]={'legos':len(ls),'rows_under':n,'chars_le300':c,'known_rows_re_voiced':rk,
          'le300':sum(l['seed_number']<=300 for l in ls),
          'eg':[(l['lego_id'],l['known_text'],l['target_text'],S[l['seed_number']]['known_text'],S[l['seed_number']]['target_text']) for l in ls[:4]],
          'ids':[l['lego_id'] for l in ls]}
# ZUT: cost of re-glossing the LATER lego of each colliding prompt (upper bound, any lego, new or not)
zk=__import__('collections').defaultdict(list)
for l in d['legos']:
  if l['is_new']: zk[P(l['known_text'])].append(l)
zl=[];zp=0
for k,ls in zk.items():
  if len({P(l['target_text']) for l in ls})>1: zp+=1; zl+=sorted(ls,key=lambda l:l['lego_id'])[1:]
n,c,rk=cost(zl); out['ZUT']={'prompts':zp,'legos_to_regloss':len(zl),'rows_under':n,'chars_le300':c,'ids':[l['lego_id'] for l in zl]}
# seeds not played (whole course; P25: must sit under a NEW lego's basket)
newk={(l['seed_number'],l['lego_index']) for l in d['legos'] if l['is_new']}
np_=[n for n in S if n in {l['seed_number'] for l in d['legos']} and not any(P(p['target_text'])==P(S[n]['target_text']) and (p['seed_number'],p['lego_index']) in newk for p in d['phrases'] if p['seed_number']==n)]
out['SEEDNOTPLAYED']={'seeds':len(np_),'le300':sum(x<=300 for x in np_),'ids':np_,'eg':[(n,S[n]['known_text'],S[n]['target_text']) for n in np_[:3]]}
nolego=[n for n in S if n not in {l['seed_number'] for l in d['legos']}]
out['SEEDS_NO_LEGO']=nolego
# QMARK
q=[p for p in d['phrases'] if p['known_text'].strip().endswith('?')!=p['target_text'].strip().endswith('?')]
out['QMARK']={'rows':len(q),'le300':sum(p['seed_number']<=300 for p in q),'known_missing':sum(not p['known_text'].strip().endswith('?') for p in q),'eg':[(p['id'],p['known_text'],p['target_text']) for p in q[:4]]}
# real tags: parens/slash anywhere known
t=[x for x in d['legos']+d['phrases'] if re.search(r'[()/]',x['known_text'] or '')]
out['TAGS_REAL']=len(t)
json.dump(out,open(sys.argv[2],'w'),indent=1,ensure_ascii=False)
for f,v in out.items(): print(f, {k:v[k] for k in v if k not in ('eg','ids')} if isinstance(v,dict) else v)
