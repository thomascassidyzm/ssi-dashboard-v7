# Groups the chk2 findings for glg_for_eng into families with counts and audio-character estimates (cs #718). Offline, dump file only.
import json,re,collections,sys
d=json.load(open(sys.argv[1]))
W=lambda s: re.findall(r"[^\W\d_]+(?:'[^\W\d_]+)?",(s or '').lower()); P=lambda s:' '.join(W(s))
S={s['seed_number']:s for s in d['seeds']}
rows=collections.defaultdict(list)
for p in d['phrases']: rows[(p['seed_number'],p['lego_index'])].append(p)
L={l['lego_id']:l for l in d['legos']}
intro={i.get('lego_id'):i for i in d.get('intros',[])}
SYN=set('S0067L01 S0083L03 S0085L01 S0091L01 S0092L03 S0076L03 S0106L02 S0111L02 S0122L01 S0123L01 S0124L02 S0126L01 S0129L01 S0181L01 S0232L01 S0246L01 S0277L01 S0284L01 S0331L01 S0022L02 S0049L01 S0056L01 S0490L03 S0260L01 S0142L02'.split())
REFL=set('S0100L01 S0106L01 S0110L03 S0147L02 S0173L01'.split())
CLIT=set('S0152L01 S0214L01 S0223L01 S0227L01 S0229L02 S0279L01'.split())
fam=collections.defaultdict(list)
for l in d['legos']:
  s=S[l['seed_number']]
  if not l['is_new'] or P(l['known_text']) in P(s['known_text']): continue
  k=l['lego_id']; sw=set(W(s['known_text']))
  if k in SYN: f='K-SYN'
  elif k in REFL: f='K-REFL'
  elif k in CLIT: f='K-CLIT'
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
    if l.get('presentation_audio_id'): c+=len("The Galician for '' is: ")+g   # intro says the gloss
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
