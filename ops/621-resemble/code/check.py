"""Compare each made take with the clip that was served when it was made (runs in the enhancer's venv, numpy only).
  check.py <workdir> [max]   -> <workdir>/check.json and a printed table; downloads each 'before' once."""
import json,os,sys,subprocess,numpy as np
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import measure as M
ST='/home/tomcassidy/.local/state/popty-enhancement/'
W=sys.argv[1];N=int(sys.argv[2]) if len(sys.argv)>2 else 50
os.makedirs(W+'/before',exist_ok=True)
def mel(f):
    a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','16000','-f','f32le','-'],capture_output=True).stdout,dtype='<f4').astype(float)
    n=512;x=np.lib.stride_tricks.sliding_window_view(np.pad(a,256),n)[::160]*np.hanning(n)
    P=np.abs(np.fft.rfft(x,axis=1))**2;e=np.unique(np.geomspace(4,200,25).astype(int))
    return np.log10(np.stack([P[:,i:j].mean(1) for i,j in zip(e,e[1:])],1)+1e-9)
def words(b,a):
    """Lowest 200 ms match of the two spectrograms over speech, and overall: a changed or lost sound shows as a dip."""
    B,A=mel(b),mel(a);best=(-9,)
    for lag in range(-8,9):
        p,q=(B[max(0,-lag):],A[max(0,lag):]);n=min(len(p),len(q));p,q=p[:n],q[:n]
        p=np.maximum(p,p.max()-5);q=np.maximum(q,q.max()-5);c=np.corrcoef(p.ravel(),q.ravel())[0,1]
        if c>best[0]:best=(c,p,q)
    c,p,q=best;en=p.max(1);v=[]
    for i in range(0,len(p)-20,5):
        if en[i:i+20].mean()>en.max()-2: v.append(np.corrcoef(p[i:i+20].ravel(),q[i:i+20].ravel())[0,1])
    return round(float(c),3),round(float(min(v)),3) if v else None
def one(t):
    b=f"{W}/before/{t['audioId']}.mp3";a=f"{ST}prepared/{t['audioId']}.mp3"
    if not os.path.exists(b): subprocess.run(['curl','-sfo',b,'https://audio.ssicdn.com/'+t['fromKey']],check=True)
    mb,ma=M.meas(b),M.meas(a);c,lo=words(b,a)
    d={k:round(ma[k]-mb[k],2) for k in mb if mb[k] is not None}
    bad=list(t['check']['bad'])
    if abs(d['dur'])>.08:bad.append('length')
    if abs(d['speech'])>max(.15,mb['speech']*.05):bad.append('speech-length')
    if ma['tp']>-0.5:bad.append('peak')
    if abs(d['lufs'])>1.5:bad.append('level')
    if c<.8 or (lo is not None and lo<.45):bad.append('spectrum-mismatch')
    return dict(id=t['audioId'],voice=t['voiceId'][6:].split('_')[0],belt=t['belt'],course=t['courseCode'],status=t['status'],key=t['fromKey'],before=mb,after=ma,delta=d,match=c,low=lo,bad=bad)
q=json.load(open(ST+'queue.json'))['items']
made=sorted((t for t in q if t.get('fromKey') and t.get('preparedAt') and os.path.exists(f"{ST}prepared/{t['audioId']}.mp3")),key=lambda t:t['preparedAt'])[:N]
with ThreadPoolExecutor(6) as ex: R=list(ex.map(one,made))
json.dump(R,open(W+'/check.json','w'))
print('id voice belt | before dur speech lufs tp | change dur speech lufs 4-8k 8-12k sib low | match low | bad')
for r in R:
    b,d=r['before'],r['delta'];print(r['id'][:8],r['voice'],r['belt'],'|',b['dur'],b['speech'],b['lufs'],r['after']['tp'],'|',d['dur'],d['speech'],d['lufs'],d['4000-8000'],d['8000-12000'],d['sib'],d['80-250'],'|',r['match'],r['low'],'|',','.join(r['bad']),r['status'])
for v in ('dan','eleri'):
    l=[r for r in R if r['voice']==v]
    if l: print(v,len(l),{k:[round(float(np.percentile([r['delta'][k] for r in l],p)),1) for p in (10,50,90)] for k in ('4000-8000','sib','8000-12000','80-250','lufs')},'bad',sum(bool(r['bad']) for r in l))
