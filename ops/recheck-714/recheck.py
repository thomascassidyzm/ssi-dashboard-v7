import json,re,collections
d=json.load(open('hin_for_eng_full.json'))
W=lambda s: re.findall(r"[^\W\d_]+",(s or '').lower()); P=lambda s:' '.join(W(s))
Lg={l['lego_id']:l for l in d['legos']}; seeds={s['seed_number']:s for s in d['seeds']}
ph={p['id'].split(':')[-1]:p for p in d['phrases']}
rows=collections.defaultdict(list)
for p in d['phrases']: rows[f"S{p['seed_number']:04d}L{p['lego_index']:02d}"].append(p)
item=None; out=[]
for line in open('plan_hin.txt'):
  m=re.match(r'^(\d)\. ',line)
  if m: item=int(m.group(1)); continue
  f=[x.strip() for x in line.split('|')]
  if len(f)<9 or not f[0].isdigit(): continue
  seed,lid,cur,fix=f[0],f[1],f[2],f[3]
  rec=dict(item=item,seed=int(seed),id=lid,cur=cur,fix=fix,rows=f[7],chars=f[8])
  k0,_,t0=cur.partition(' = ')
  nm=re.match(r'→ (.+?) = (.+?)( \(set is_new=false\))?$',fix)
  if lid in Lg:
    l=Lg[lid]; now=(l['known_text'],l['target_text']); rec['now']=f"{now[0]} = {now[1]}"; rec['upd']=l['updated_at'][:10]
    rec['nrows']=len(rows[lid])
    if nm and now[0].strip()==nm.group(1).strip() and now[1].strip()==nm.group(2).strip(): st='already-fixed'
    elif P(now[0])==P(k0) and P(now[1])==P(t0): st='still-valid'
    else: st='row-changed'
  elif lid in ph:
    p=ph[lid]; rec['now']=f"{p['known_text']} = {p['target_text']}"; rec['upd']=p['updated_at'][:10]
    if item==4:
      twins=[q for q in rows[lid[:8]] if q['id']!=p['id'] and P(q['known_text'])==P(p['known_text']) and P(q['target_text'])==P(p['target_text'])]
      st='still-valid' if twins else 'already-fixed'
    elif item==5:
      st='already-fixed' if p['target_text'].strip().endswith('?') else ('still-valid' if P(rec['now'])==P(cur) else 'row-changed')
  elif re.match(r'S\d{4}L\d\d$',lid): st='gone'
  else: st='special'
  rec['st']=st; out.append(rec)
json.dump(out,open('recheck_hin.json','w'),ensure_ascii=False,indent=0)
print(collections.Counter((r['item'],r['st']) for r in out))
for r in out:
  if r['st']!='still-valid': print(r['item'],r['st'],r['id'],'|',r['cur'],'| now:',r.get('now'),'|',r.get('upd'),'|',r['fix'][:60])
# item 6/7/8
print('S0001L01',Lg['S0001L01']['known_text'],Lg['S0001L01']['target_text'],'rows',len(rows['S0001L01']))
print('pakka legos',[l['lego_id'] for l in d['legos'] if 'पक्का' in l['target_text']], 'rows',sum('पक्का' in p['target_text'] for p in d['phrases'] if p['seed_number']<=300))
print('to S49 rows',[p['id'] for p in rows['S0049L02'] if 'तो' in W(p['target_text'])], 'to legos',[l['lego_id'] for l in d['legos'] if P(l['target_text'])=='तो'][:3])
s8=[42,47,56,58,59,64,70,79,83,88,92,96,106,107,110,119,120,123,124,127,131,134,146,150,151,152,155,158,159,160,161,162,163,171,172,174,175,176,179,181,182,186,189,191,194,195,197,199,201,205,206,208,209]
ns=[s for s in range(1,669) if s in seeds and not any(P(p['target_text'])==P(seeds[s]['target_text']) for p in d['phrases'] if p['seed_number']==s)]
print('seed not played 1-300',len([s for s in ns if s<=300]),'301-668',len([s for s in ns if s>300]))
print('changed since 7 Dec: legos',sum(l['updated_at']>='2026-12-07T04' and l['seed_number']<=300 for l in d['legos']),'phrases',sum(p['updated_at']>='2026-12-07T04' and p['seed_number']<=300 for p in d['phrases']))
