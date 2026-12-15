# cs #721 pol re-check of the 7 Dec plan. Offline, on the dump file. Run in $CS_SCRATCH:
#   python3 recheck_pol.py pol_for_eng_full.json plan_pol_7dec.txt
import json,re,sys,collections
d=json.load(open(sys.argv[1])); plan=open(sys.argv[2]).read().splitlines()
T=lambda s:(s or '').lower().replace('?',' ').replace('.',' ').replace(',',' ').replace('!',' ').split()   # whitespace tokens
P=lambda s:' '.join(T(s))
Lg={l['lego_id']:l for l in d['legos']}; seeds={s['seed_number']:s for s in d['seeds']}
ph={p['id'].split(':')[-1]:p for p in d['phrases']}
rows=collections.defaultdict(list)
for p in d['phrases']: rows[f"S{p['seed_number']:04d}L{p['lego_index']:02d}"].append(p)
item=None; out=[]
for line in plan:
  m=re.match(r'^(\d)\. ',line)
  if m: item=int(m.group(1)); continue
  f=[x.strip() for x in line.split('|')]
  if len(f)<9 or not f[0].isdigit() or item is None or item>6: continue
  lid,cur,fix=f[1],f[2],f[3]; rec=dict(item=item,id=lid,cur=cur,fix=fix,rows=f[7],chars=f[8])
  k0,_,t0=cur.partition(' = ')
  nm=re.match(r'→ (.+?) = (.+?)( \(reuse.*\))?$',fix); kn=re.match(r'→ (?:seed )?known (.+)$',fix)
  if lid in Lg:
    l=Lg[lid]; now=(l['known_text'],l['target_text']); rec['now']=' = '.join(now); rec['upd']=l['updated_at'][:10]; rec['nrows']=len(rows[lid])
    if nm and now[0].strip()==nm.group(1).strip() and now[1].strip()==nm.group(2).strip(): st='already-fixed'
    elif P(now[0])==P(k0) and P(now[1])==P(t0): st='still-valid'
    else: st='row-changed'
  elif lid in ph:
    p=ph[lid]; rec['now']=f"{p['known_text']} = {p['target_text']}"; rec['upd']=p['updated_at'][:10]
    if kn and p['known_text'].strip()==kn.group(1).strip(): st='already-fixed'
    elif P(rec['now'])==P(cur): st='still-valid'
    else: st='row-changed'
  elif lid.isdigit():
    s=seeds[int(lid)]; rec['now']=s['known_text']; st='already-fixed' if kn and s['known_text'].strip()==kn.group(1).strip() else ('still-valid' if P(s['known_text'])==P(k0) else 'row-changed')
  elif re.match(r'S\d{4}L\d\d',lid): st='gone'
  else: st='special'
  rec['st']=st; out.append(rec)
json.dump(out,open('recheck_pol.json','w'),ensure_ascii=False,indent=0)
print(collections.Counter((r['item'],r['st']) for r in out))
for r in out:
  if r['st']!='still-valid': print(r['item'],r['st'],r['id'],'|',r['cur'],'| now:',r.get('now'),'|',r.get('upd'))
# elderly rows outside S0264L01
print('elderly rows', [(p['id'],p['seed_number']) for p in d['phrases'] if 'elderly' in T(p['known_text'])])
# item 7
print('S0001L01',Lg['S0001L01']['known_text'],Lg['S0001L01']['target_text'],'rows',len(rows['S0001L01']))
print('LEGOs with 0 rows',[(l['lego_id'],l['is_new']) for l in d['legos'] if not rows[l['lego_id']]])
# item 6: is each "untaught" word now taught by a LEGO at or before the row's seed? (LEGO target tokens, incl. components)
def taught(w,seed):
  hit=[]
  for l in d['legos']:
    txt=l['target_text']+' '+json.dumps(l.get('components') or '',ensure_ascii=False)
    if w in T(txt) and l['seed_number']<=seed: hit.append(l['lego_id'])
  return hit[:3]
for w,s in [('też',225),('uczy',226),('by',203),('stało',203),('żadnych',279),('niego',267),('nią',269),('zaczęła',229),('tata',235),('przed',235),('spotkałem',232),('najważniejszą',256),('zajęta',198),('weekendem',236)]:
  allh=[l['lego_id'] for l in d['legos'] if w in T(l['target_text'])][:3]
  print('word',w,'row seed',s,'taught by then:',taught(w,s),'any LEGO:',allh)
# item 8
ns=[s for s in range(1,669) if s in seeds and not any(P(p['target_text'])==P(seeds[s]['target_text']) for p in d['phrases'] if p['seed_number']==s)]
print('seed not played 1-300',len([s for s in ns if s<=300]),'301-668',len([s for s in ns if s>300]))
old=[4,5,7,9,14,15,18,19,22,23,29,30,31,34,35,37,39,41,44,46,47,48,52,55,56,57,58,59,60,61,67,73,75,79,80,81,82,96,97,103,106,110,113,120,121,122,131,134,142,143,163,166,168,175,178,181,183,185,186,188,189,190,191,193,194,195,197,199,200,203,204,206,208,209,210,211,212,215,217,219,220,221,222,223,226,229,231,234,235,236,238,239,242,244,245,250,262,268,269,271,272,273,276,277,278,279,280,282,288,291,292,294,297,299]
print('of the 114: still missing',len([s for s in old if s in ns]),'now played',[s for s in old if s not in ns],'new missing 1-300',[s for s in ns if s<=300 and s not in old])
# item 9
print('S0108 rows no t2',sum(1 for p in d['phrases'] if p['seed_number']==108 and not p.get('target2_audio_id')))
print('changed since 7 Dec 1-300: legos',[l['lego_id'] for l in d['legos'] if l['updated_at']>='2026-12-07T03:40' and l['seed_number']<=300],'phrases',[p['id'] for p in d['phrases'] if p['updated_at']>='2026-12-07T03:40' and p['seed_number']<=300][:20])
print('totals legos',len(d['legos']),'rows',len(d['phrases']),'rows 301+',sum(p['seed_number']>300 for p in d['phrases']),'301+ with audio',sum(p['seed_number']>300 and bool(p.get('target1_audio_id')) for p in d['phrases']))
