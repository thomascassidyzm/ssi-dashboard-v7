"""Dan and Eleri clips by belt in the live South Welsh course, and the morning line.  belts.py <queue.json>"""
import json,gzip,os,sys
from datetime import datetime as D,timedelta as T,timezone as Z
from collections import Counter,defaultdict
H=os.path.dirname(os.path.abspath(__file__))+'/../'
B=[('White',1),('Yellow',14),('Orange',34),('Green',69),('Blue',129),('Purple',237),('Brown',533),('Black',732)]
belt=lambda r:[n for n,a in B if r>=a][-1]
use=json.load(gzip.open(H+'inuse.json.gz'))['cym_sv2_for_eng'];C=[l.rstrip('\n').split('\t') for l in gzip.open(H+'census.tsv.gz','rt')][1:]
Q=json.load(open(sys.argv[1]));q=Q['items'];st={t['audioId']:t for t in q};now=D.now(Z.utc)
N=defaultdict(Counter);seen=set()
for r in C:
    if r[0] not in use or r[0] in seen:continue
    seen.add(r[0]);t=st.get(r[0]);v='Dan' if 'dan' in r[2] else 'Eleri'
    s=('live' if r[7]=='enhanced' else 'NOT-IN-QUEUE') if not t else {'done':'live','ready':'made','held':'aside','failed':'aside'}.get(t['status'],'left')
    N[belt(use[r[0]][0]),v][s]+=1;N['Total',v][s]+=1
print('belt voice total live made left aside not-in-queue')
for b in [n for n,_ in B]+['Total']:
    for v in('Dan','Eleri'):c=N[b,v];print(b,v,sum(c.values()),c['live'],c['made'],c['left'],c['aside'],c['NOT-IN-QUEUE'])
mk=sorted(D.fromisoformat(t['preparedAt'].replace('Z','+00:00')) for t in q if t.get('preparedAt'));h=(now-mk[0]).total_seconds()/3600;ph=len(mk)/h;l2=sum(now-m<T(hours=2) for m in mk)/2
left=[t for t in q if t['status'] in('pending','running')]
print('made',len(mk),'live',sum(t['status']=='done' for t in q),'left',len(left),'aside',sum(t['status'] in('held','failed') for t in q),'per hour since start %.0f, last 2h %.0f'%(ph,l2),'finish',now+T(hours=len(left)/ph))
f={}
for i,t in enumerate(left):f[t.get('belt') or t['kind']]=now+T(hours=(i+1)/ph)
for k,v in f.items():print(' ',k,v.strftime('%a %d %b %H:%MZ'))
