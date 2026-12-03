exec(open(__import__('os').path.join(__import__('os').path.dirname(__file__),'load.py')).read())
def toks(t): return ' '+' '.join(ni(t.replace('’',"'")))+' '
taught=[]  # (seed, text-norm, source)
for l in legos.values():
    if l['is_new']: taught.append((l['seed_number'],toks(l['target_text']),l['lego_id']))
for p in rows:
    if p['_isnew'] and p['phrase_role']=='component' and p.get('introduce')!=False:
        taught.append((p['seed_number'],toks(p['target_text']),short(p)))
out=[]
for l in sorted(legos.values(),key=lambda l:l['lego_id']):
    if l['is_new']: continue
    f=toks(l['target_text'])
    before=[t for t in taught if t[1].find(f)>=0 and t[0]<=l['seed_number']]
    anyt=[t for t in taught if t[1].find(f)>=0]
    played=[p for p in rows if p['_isnew'] and p['phrase_role']!='component' and toks(p['target_text']).find(f)>=0]
    early=[p for p in played if p['seed_number']< (min([t[0] for t in anyt]) if anyt else 10**6)]
    if not before:
        out.append({'lego':l['lego_id'],'seed':l['seed_number'],'known':l['known_text'],'target':l['target_text'],
          'first_taught':(min(anyt)[2],min(anyt)[0]) if anyt else None,'played_rows':len(played),'played_before_taught':[short(p) for p in early],
          'seed_zh':seeds[l['seed_number']]['known_text'],'seed_it':seeds[l['seed_number']]['target_text'],
          'seed_has_new':any(x['is_new'] for x in seeds[l['seed_number']]['legos'])})
json.dump(out,open('f2-raw.json','w'),ensure_ascii=False,indent=1)
print('not-new',sum(1 for l in legos.values() if not l['is_new']),'never taught by own seed',len(out))
for o in out: print(o['lego'],o['known'],'=',o['target'],'| first taught',o['first_taught'],'| played rows',o['played_rows'],'early',len(o['played_before_taught']),'| seed has new',o['seed_has_new'])
