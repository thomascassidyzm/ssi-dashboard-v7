# build_plan.py: merge keeps*.tsv + refill*.tsv over dump_*.txt into plan.csv, counts, chars, before/after.
import csv,glob,re,json,sys
bands={'A':'301-400','B':'401-500','C':'501-600','D':'601-668'}
baskets={}  # lego -> dict(band,seed,head,rows[(tflag,rowid,known,target)])
import os
SJ=json.load(open(os.environ['SEEDS']))['seeds']
live={l['lego_id']:[p for p in (l.get('basket_phrases') or [])] for x in SJ for l in x['legos']}
for b in 'ABCD':
    cur=None
    for ln in open(f'dump_{b}.txt'):
        ln=ln.rstrip('\n')
        m=re.match(r'## (S(\d{4})L\d\d) NEED (\d+) \[(.*?)\]',ln)
        if m: cur=m.group(1); baskets[cur]=dict(band=b,seed=int(m.group(2)),lego=m.group(4),rows=[]); continue
        m=re.match(r'(T| )([BU]\d\d) (.*) = (.*)$',ln)
        if m and cur: baskets[cur]['rows'].append((m.group(1)=='T',cur+m.group(2),m.group(3),m.group(4)))
keeps={l.split('\t')[1] for f in glob.glob('keeps*.tsv') for l in open(f) if l.startswith('K\t')}
adds={};drops=set()
for f in sorted(glob.glob('refill*.tsv')):
    for l in open(f):
        p=l.rstrip('\n').split('\t')
        if len(p)<4: continue
        if p[1]=='drop': drops.add((p[0],p[3])); continue
        adds.setdefault(p[0],[]).append((p[1],p[2],p[3],p[4] if len(p)>4 else ''))
for k in adds: adds[k]=[a for a in adds[k] if (k,a[2]) not in drops]
out=csv.writer(open('plan.csv','w',newline=''))
out.writerow(['band','seed','lego_id','lego','row_id','action','old_known','old_target','new_known','new_target','k57'])
cnt={b:dict(kept=0,deleted=0,added=0,T=0,before=0,after=0) for b in 'ABCD'}
chars_en=chars_ja=0;k57=0;short=[]
for lid,B in sorted(baskets.items()):
    c=cnt[B['band']]
    nb=len(live.get(lid,[]));c['before']+=nb;c['after']+=nb;B['nb']=nb
    for t,rid,kn,tg in B['rows']:
        if not t: continue
        c['T']+=1
        if rid in keeps: c['kept']+=1; out.writerow([bands[B['band']],B['seed'],lid,B['lego'],rid,'keep',kn,tg,'','',''])
        else: c['deleted']+=1;c['after']-=1; out.writerow([bands[B['band']],B['seed'],lid,B['lego'],rid,'delete',kn,tg,'','',''])
    for role,kn,tg,note in adds.get(lid,[]):
        c['added']+=1;c['after']+=1;chars_en+=len(kn);chars_ja+=len(tg);k57+=bool(note)
        out.writerow([bands[B['band']],B['seed'],lid,B['lego'],'new-'+role,'add','','',kn,tg,note])
    n=nb-sum(1 for r in B['rows'] if r[0] and r[1] not in keeps)+len(adds.get(lid,[]));B['n']=n
    if n<10: short.append((lid,n))
for b in 'ABCD': print(bands[b],cnt[b])
print('added EN chars',chars_en,'JA chars',chars_ja,'JA x2',2*chars_ja,'total Cartesia',chars_en+2*chars_ja,'K57 rows',k57)
print('baskets under 10:',len(short),short[:40])

json.dump({k:dict(before=v['nb'],after=v['n'],lego=v['lego']) for k,v in baskets.items()},open(os.environ.get('BA','/dev/null'),'w'))
