import os,random,sys,subprocess,statistics as st,json
from concurrent.futures import ThreadPoolExecutor
S=os.environ['CS_SCRATCH'];sys.path.insert(0,S+'/scripts')
from meas import meas,BANDS
rows=[l.rstrip('\n').split('\t') for l in open(S+'/census.tsv')][1:]
def g(r):
    v=r[2][6:10];m=r[6][:7]
    if r[7]=='enhanced':return v+' enhanced'
    if m=='2026-12' and r[7]=='failed-plain':return v+' 16-18 Dec failed'
    if m in('2026-10','2026-11') and r[7]=='never-tried':return v+' Oct-Nov plain'
G={}
for r in rows:
    if r[10] and r[11] and len(r[12])>15 and g(r):G.setdefault(g(r),[]).append(r)
random.seed(621);os.makedirs(S+'/samp',exist_ok=True)
jobs=[(k,r,w) for k,v in sorted(G.items()) for r in random.sample(v,10) for w in('raw','served')]
def do(j):
    k,r,w=j;key=r[11] if w=='raw' else r[10];f=S+'/samp/'+key.replace('/','_')
    if not os.path.exists(f):subprocess.run(['curl','-sf','https://audio.ssicdn.com/'+key,'-o',f])
    try:return k,w,meas(f)
    except Exception as e:return k,w,None
with ThreadPoolExecutor(8) as ex:res=list(ex.map(do,jobs))
cols=['speech','floor','snr','lufs']+[b[0] for b in BANDS]
print('median of 10',cols)
for k in sorted(G):
    for w in('raw','served'):
        m=[r for a,b,r in res if a==k and b==w and r]
        print(f'{k:24}{w:7} n={len(m)}',[round(st.median(x[c] for x in m if x[c] is not None),1) for c in cols])
