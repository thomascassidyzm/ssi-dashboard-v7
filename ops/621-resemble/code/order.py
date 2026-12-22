import csv,json,os,sys
S=os.environ['CS_SCRATCH']
rows=list(csv.DictReader(open(S+'/census.tsv'),delimiter='\t',quoting=csv.QUOTE_NONE)); use=json.load(open(S+'/inuse.json'))
v2=use['cym_sv2_for_eng']; so=use['cym_s_for_eng']
B=[('White',1),('Yellow',14),('Orange',34),('Green',69),('Blue',129),('Purple',237),('Brown',533),('Black',732)]
belt=lambda r:[n for n,a in B if r>=a][-1]
HOLD=('7db117ae','fcd489da','8308773e','76d4ede6','91166288')
FIRST=('a6870bbb','e6ef6a18')
done=lambda r:r['verdict']=='enhanced'; kept=lambda r:'quieter' in r['reason'] or r['verdict'].startswith('tried')
wb=json.load(open(S+'/watson-batch.json')); items=wb['items'] if isinstance(wb,dict) else wb
old={t['audioId'] for t in items if t.get('status')=='held' and 'quieter' in (t.get('reason') or '')}
live={r['played_id'] for r in json.load(open(S+'/truth.json'))['rows'] if r['kind']=='pod' and r['role']=='pod-target'}
out=[]
for r in rows:
    if done(r): continue
    i=r['id']; k=kept(r) or i in old; o={'id':i,'course':r['course'],'voice':r['voice']}
    if i.startswith(HOLD): out.append(((9,),{**o,'kind':'hold','hold':'awaiting-re-record'})); continue
    if i in v2: o['belt']=belt(v2[i][0]); o['kind']='course'; key=(0 if i.startswith(FIRST) else 1 if k else 2,*v2[i])
    elif i in so: o['kind']='older-south'; key=(1 if k else 4,*so[i])
    elif i in live: o['kind']='dialogue'; key=(3,r['course']!='cym_sv2_for_eng',r['course'],r['day'],i)
    elif k: o['kind']='not-heard'; key=(5,r['course'],i)
    elif r['dialogue']=='1': continue
    else: continue
    out.append((key,o))
out.sort(key=lambda x:x[0]); its=[o for _,o in out]
from collections import Counter
print(len(its),Counter(o['kind'] for o in its),Counter(k[0] for k,_ in out),'old',len(old)); print(Counter(o.get('belt') for o in its)); print(its[:3])
os.makedirs('tools/audio/resemble',exist_ok=True)
open('tools/audio/resemble/order.json','w').write('{"made":"2026-12-22","from":"tools/audio/take-enhance-census.cjs and the live South Welsh round order","items":[\n'+',\n'.join(json.dumps(o,separators=(',',':')) for o in its)+'\n]}\n')
