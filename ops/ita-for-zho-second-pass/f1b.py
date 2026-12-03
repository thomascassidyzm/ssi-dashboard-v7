exec(open(__import__('os').path.join(__import__('os').path.dirname(__file__),'load.py')).read())
items=[]
for l in legos.values():
    if l['is_new']: items.append(('LEGO',l['lego_id'],l['known_text'],l['target_text'],l['seed_number']))
for p in rows:
    if p['_isnew'] and p['phrase_role']!='component': items.append((p['phrase_role'],short(p),p['known_text'],p['target_text'],p['seed_number']))
g=collections.defaultdict(list)
for it in items: g[nz(it[2])].append(it)
cold=[];buildonly=[]
for k,v in g.items():
    forms=collections.defaultdict(list)
    for x in v: forms[' '.join(ni(x[3]))].append(x)
    if len(forms)<2: continue
    coldforms=[f for f,xs in forms.items() if any(x[0] in('LEGO','use') for x in xs)]
    rec={'known':k,'seed':min(x[4] for x in v),'forms':{f:[(x[0],x[1],x[4],x[3]) for x in xs] for f,xs in forms.items()}}
    (cold if len(coldforms)>=2 else buildonly).append(rec)
cold.sort(key=lambda r:r['seed']); buildonly.sort(key=lambda r:r['seed'])
json.dump({'cold':cold,'buildonly':buildonly},open('f1-tiered.json','w'),ensure_ascii=False,indent=1)
print('cold',len(cold),'buildonly',len(buildonly))
for r in cold:
    print(r['seed'],r['known'],' || '.join(f"{f} [{', '.join(i[0][0]+':'+i[1] for i in xs[:3])}]" for f,xs in r['forms'].items()))
print('--- build-only')
for r in buildonly: print(r['seed'],r['known'],' || '.join(f"{f} [{', '.join(i[0][0]+':'+i[1] for i in xs[:3])}]" for f,xs in r['forms'].items()))
