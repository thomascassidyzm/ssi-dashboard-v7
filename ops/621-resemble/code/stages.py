"""Where does the 4-8 kHz loss come from? Per made take whose raw Resemble result is still kept:
  T trimmed original, R raw Resemble result, B clip as served before, F finished Resemble clip.  (enhancer's venv python)
  Resemble's own change = R-T; our steps' change on a plain take = B-T, on the enhanced one = F-R.
  stages.py <workdir> [every-nth]"""
import json,os,sys,subprocess,numpy as np
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import measure as M
import gzip
ST='/home/tomcassidy/.local/state/popty-enhancement/';W=sys.argv[1];K=int(sys.argv[2]) if len(sys.argv)>2 else 8
H=os.path.dirname(os.path.abspath(__file__));c=H+'/census.tsv.gz'
C={l.split('\t')[0]:l.rstrip('\n').split('\t') for l in gzip.open(c if os.path.exists(c) else H+'/../census.tsv.gz','rt')}
os.makedirs(W+'/st',exist_ok=True)
def get(key,f):
    if not os.path.exists(f):subprocess.run(['curl','-sfo',f,'https://audio.ssicdn.com/'+key],check=True)
def one(t):
    i=t['audioId'];p=f'{W}/st/{i}';raw=C[i][11];u=t['cut']
    get(raw,p+'.webm');get(t['fromKey'],p+'.B.mp3')
    subprocess.run(['ffmpeg','-y','-v','error','-i',p+'.webm','-af',f"atrim=start={u['from']:.3f}:end={u['to']:.3f},asetpts=PTS-STARTPTS",'-ac','1','-c:a','pcm_f32le',p+'.T.wav'],check=True)
    return i,t['voiceId'],C[i][6][:7],[M.meas(f) for f in(p+'.T.wav',ST+'cache/'+t['cacheFile'],p+'.B.mp3',ST+'prepared/'+i+'.mp3')]
q=json.load(open(ST+'queue.json'))['items']
q=[t for t in q if t.get('cacheFile') and t['audioId'] in C and C[t['audioId']][11] and os.path.exists(ST+'cache/'+t['cacheFile']) and os.path.exists(ST+f"prepared/{t['audioId']}.mp3")]
q=q[::K]+[t for t in q if 'eleri' in t['voiceId']][:12]
with ThreadPoolExecutor(4) as ex:R=list(ex.map(one,q))
json.dump(R,open(W+'/stages.json','w'))
G={}
for i,v,m,x in {r[0]:r for r in R}.values():G.setdefault((v[6:10],m),[]).append(x)
print('median dB change, bands relative to the voice: Resemble alone (R-T) | our steps on plain (B-T) | our steps on Resemble (F-R) | total (F-B)')
for g,l in sorted(G.items()):
    for b in('80-250','250-1000','1000-4000','4000-8000','sib','8000-12000','12000-16000'):
        d=lambda p,q:round(float(np.median([x[p][b]-x[q][b] for x in l])),1)
        print(*g,'n=',len(l),b.ljust(12),d(1,0),'|',d(2,0),'|',d(3,1),'|',d(3,2))
