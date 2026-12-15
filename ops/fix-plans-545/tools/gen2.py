import json,re,collections,urllib.parse,sys
course,lang,wk=sys.argv[1],sys.argv[2],sys.argv[3]
cfg=json.load(open(f'cfg_{course}.json'))
d=json.load(open(f'{course}_full.json')); R=json.load(open(f'calc_{course}.json'))
W=lambda s: re.findall(r"[^\W\d_]+",(s or '').lower())
P=lambda s:' '.join(W(s))
Lg={l['lego_id']:l for l in d['legos']}
seeds={s['seed_number']:s for s in d['seeds']}
nv=lambda p: sum(1 for k in ('target1_audio_id','target2_audio_id') if p.get(k))
def first_taught(t,excl):
  best=9999
  for l in d['legos']:
    if l['lego_id'] in excl or not l['is_new']: continue
    if t in W(l['target_text']) or any(t in W(c.get('target','')) for c in (l.get('components') or [])): best=min(best,l['seed_number'])
  for r in R:
    if r['act']=='R' and r['c'] and t in W(r['c']): best=min(best,r['seed'])
  return best
KN=[0];KC=[0]
gone_ids={r['a'] for r in R if r['act'] in('D','M')}
def knock(r):
  if r['act'] not in ('R','D') or r['a'] not in Lg: return ''
  l=Lg[r['a']]; old=set(W(l['target_text']))
  gone=list(old-set(W(r['c']))) if r['act']=='R' else list(old)
  if r['act']=='R' and not r['c']: return ''
  out=[]
  for t in gone:
    ft=first_taught(t,{r['a']}|gone_ids)
    n=[p for p in d['phrases'] if p['seed_number']<ft and t in W(p['target_text']) and P(p['target_text'])!=P(l['target_text'])]
    if n: out.append(f"{len(n)} rows use {t} "+(f"before S{ft:04d} teaches it" if ft<9999 else "and nothing else teaches it")); KN[0]+=len(n); KC[0]+=sum(len(p['target_text'])*nv(p) for p in n if p['seed_number']<=300)
  return '; '.join(out)+(': reword at apply' if out else '')
def wl(w): return f"[Wiktionary: {w}](https://en.wiktionary.org/wiki/{urllib.parse.quote(w)}#{wk})"
def head(t):
  ws=[w for w in W(t) if len(w)>2] or W(t); return max(ws,key=len) if ws else t
def src(r):
  a=r['act']
  if a=='R': return wl(head(r['c'] or Lg[r['a']]['target_text']))+f"; seed {r['seed']} sentence"
  if a in('EK','ET'): return "the row's own "+lang+" ("+wl(head(r['cur'].split(' = ',1)[1]))+")"
  if a=='KT': return wl(head(Lg.get(cfg.get('kt_lego',''),{}).get('target_text','') or r['b']))
  if a=='M': return f"seed {r['seed']} sentence; the LEGO it folds into"
  if a=='X': return "the twin row (identical known and target)" if r['item']=='Q' else "canon: untaught word → LEGO at the earliest seed whose sentence has it"
  if a=='D': return f"seed {r['seed']} sentence does not contain it"
  if a=='MV': return f"seed {r['b']} sentence"
  if a=='SK': return f"seed {r['seed']}'s own {lang}"
  return ''
def fix(r):
  a=r['act']
  if a=='R':
    k=r['b'] or Lg[r['a']]['known_text']; t=r['c'] or Lg[r['a']]['target_text']
    return f"→ **{k} = {t}**"+(" (reuse: set is_new=false)" if 'reuse' in r['why'] else "")
  if a=='M': return f"merge into {r['b']}: delete its debut, re-parent its rows"
  if a=='D': return "delete the LEGO, re-cut its rows (see knock-on)"
  if a=='X': return "delete the row"
  if a=='EK': return f"→ known **{r['b']}**"
  if a=='ET': return f"→ target **{r['b']}**"
  if a=='KT': return f"'{r['a']}' → '{r['b']}' in the known of: "+', '.join(r['ids'])
  if a=='SK': return f"→ seed known **{r['b']}**"
  if a=='MV': return f"move to seed {r['b']} (same LEGO, same rows)"
def untaught_word(r):
  p=[p for p in d['phrases'] if p['id'].endswith(r['a'])][0]
  ft={}
  for l in sorted(d['legos'],key=lambda l:(l['seed_number'],l['lego_index'])):
    for w in set(W(l['target_text']))|{w for c in (l.get('components') or []) for w in W(c.get('target',''))}: ft.setdefault(w,l['seed_number'])
  ws=[w for w in W(p['target_text']) if ft.get(w,9999)>p['seed_number']]
  return 'untaught: '+', '.join(f"{w} (LEGO S{ft[w]:04d})" if w in ft else f"{w} (never a LEGO)" for w in ws)
for r in R:
  r['_k']=knock(r)
  if r['item']=='U' and not r['why']: r['why']=untaught_word(r)
agg=collections.defaultdict(lambda:[0,0,0])
for r in R: agg[r['item']][0]+=1; agg[r['item']][1]+=r['rows']; agg[r['item']][2]+=r['chars']
G=cfg['groups']; extra=cfg.get('extra',[])
o=["## Summary\n\n| # | item | fixes | rows touched | Cartesia chars |\n|---|---|---|---|---|"]
tot=[0,0,0]; n=0
for g in G:
  n+=1; a=agg[g['id']]; tot=[tot[i]+a[i] for i in range(3)]
  o.append(f"| {n} | {g['title']} | {a[0]} | {a[1]} | {a[2]:,} |")
for e in extra:
  n+=1; tot=[tot[0]+e['fixes'],tot[1]+e['rows'],tot[2]+e['chars']]
  o.append(f"| {n} | {e['title']} | {e['fixes']} | {e['rows']} | {e['chars']:,} |")
o.append(f"| (knock-on) | rows a re-cut or delete leaves using an untaught form: reword at apply | — | {KN[0]} | ≤ {KC[0]:,} |")
o.append(f"| | **total** | **{tot[0]} items** | **{tot[1]}** (+{KN[0]} knock-on) | **{tot[2]:,}** (≤ {tot[2]+KC[0]:,} with knock-on) |\n")
o.append(f"Chars are counted for seeds 1-300 only:\n\n- A changed known counts len(known) where a known clip exists.\n- A changed target counts len(target) × the voices present.\n- A changed intro counts its whole new intro text.\n- Deletes, merges and moves count 0.\n\n{course} has no LEGOs past seed 300, so every row here is costed and the \"301-668: 0, build-time\" rule does not arise.\n\n**Counted, never rendered or dry-run.**\n")
n=0
for g in G:
  n+=1
  o.append(f"## {n}. {g['title']}\n\n{g['blurb']}\n\n| seed | LEGO / row | current known = target | proposed fix | canon check | source | knock-on | rows | chars |\n|---|---|---|---|---|---|---|---|---|")
  for r in [r for r in R if r['item']==g['id']]:
    ids=r['a'] if r['act']!='KT' else '(rows below)'
    cur=r['cur'].replace('|','/')
    if len(cur)>220: cur=cur[:220]+'…'
    o.append(f"| {r['seed']} | {ids} | {cur} | {fix(r)} | {g['canon']}{'; '+r['why'] if r['why'] else ''} | {src(r)} | {r['_k'] or '—'} | {r['rows']} | {r['chars']} |")
  o.append("")
for e in extra:
  n+=1; o.append(f"## {n}. {e['title']}\n\n{e['body']}\n")
open(f'body_{course}.md','w').write('\n'.join(o)); print('KNOCK',KN[0],KC[0],'TOT',tot)
