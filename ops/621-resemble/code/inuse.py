import json,os,collections,sys
S=os.environ['CS_SCRATCH']
d=json.load(open(S+'/cyms.json'))
cen={}
for l in open(S+'/census.tsv'):
    f=l.rstrip('\n').split('\t')
    if len(f)>7: cen[f[0]]=f
voice={}
for v,l in json.load(open(S+'/clipv.json'))['voices'].items():
    for x in l: voice[x['id']]=v
for c in ('cym_sv2_for_eng','cym_s_for_eng'):
    R=json.load(open(f'{S}/rm-{c}.json'))['rounds']
    rnd={x['legoId']:x['r'] for x in R}; seedr={}
    for x in R: seedr.setdefault(x['seed'],x['r'])
    seeds=[];[seeds.append(x['seed']) for x in R if x['seed'] not in seeds[-1:]]
    print(c,'rounds',len(R),'first round of thresholds by seed id',{s:min((x['r'] for x in R if s<=x['seed']<1000),default=None) for s in (8,20,40,80,150,280,400)})
    pos=[(i+1,s) for i,s in enumerate(dict.fromkeys(x['seed'] for x in R))]
    print(' by position:',{p:[(q,s,seedr[s]) for q,s in pos if q>=p][:1] for p in (8,20,40,80,150,280,400)})
print('=====')
T=json.load(open(S+'/truth.json')); print(type(T), (list(T)[:8] if isinstance(T,dict) else T[0]))
TH={'cym_sv2_for_eng':[(1525,'Brown'),(1409,'Purple'),(128,'Blue'),(68,'Green'),(33,'Orange'),(14,'Yellow'),(1,'White')],
    'cym_s_for_eng':[(434,'Brown'),(231,'Purple'),(126,'Blue'),(69,'Green'),(34,'Orange'),(14,'Yellow'),(1,'White')]}
use={}
for c in TH:
    R=json.load(open(f'{S}/rm-{c}.json'))['rounds']; rnd={x['legoId']:x['r'] for x in R}
    seedr={}
    for x in R: seedr[x['seed']]=max(seedr.get(x['seed'],0),x['r'])
    first={}
    miss=collections.Counter()
    for h in d['hits']:
        if h['course_code']!=c: continue
        t=h['table']
        if t=='course_seeds': r=seedr.get(h['seed_number'])
        elif t=='course_legos': r=rnd.get(h['lego_id']) if h.get('is_new') else None
        else: r=rnd.get(h['lego_id'])
        if r is None: continue
        k=(r,{'course_legos':0,'course_practice_phrases':1,'course_seeds':2}[t],h.get('position') or 0)
        for i,col in enumerate(('target1_audio_id','target2_audio_id')):
            a=h.get(col)
            if a: first[a]=min(first.get(a,((99999,),)),((*k,i),))
            else: miss[(t,h.get('phrase_role'))]+=1
    use[c]=first
    out=collections.Counter()
    for a,(k,) in first.items():
        b=next(n for m,n in TH[c] if k[0]>=m); f=cen.get(a)
        v={'human_dan_cym_s':'Dan','human_eleri_cym_s':'Eleri','legacy_import':'earlier'}.get(voice.get(a),str(voice.get(a)))
        out[(b,v,f[7] if f else '-')]+=1
    print('\n',c,'distinct target clips',len(first),'empty slots',dict(miss))
    for b in [n for _,n in TH[c]][::-1]: print(b,{f'{v}/{x}':n for (bb,v,x),n in sorted(out.items()) if bb==b})
    tot=collections.Counter()
    for (b,v,x),n in out.items(): tot[(v,x)]+=n
    print('TOTAL',dict(tot))
json.dump({c:{a:list(k[0]) for a,k in f.items()} for c,f in use.items()},open(S+'/inuse.json','w'))
A=set(use['cym_sv2_for_eng']);Bb=set(use['cym_s_for_eng'])
anyptr=set(voice)
print('both',len(A&Bb), 'DE in both',len([a for a in A&Bb if a in cen]))
g=collections.Counter()
for a,f in cen.items():
    w='sv2 live' if a in A else 'cym_s live' if a in Bb else 'dialogue' if f[4] in('1','true') else 'pointed at, not served' if a in anyptr else 'no slot'
    g[(w,f[1],f[2][6:9],f[7])]+=1
for k,n in sorted(g.items()): print(k,n)
