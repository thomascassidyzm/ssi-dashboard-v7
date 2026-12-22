"""Does an s turn into a sh? For each hissy stretch in the served clip, compare its spectral centre (1.5-10 kHz) with the made take's.
  hiss.py <workdir with check.json and before/>   (enhancer's venv python, a few seconds)"""
import json,sys,subprocess,gzip,os,numpy as np
from concurrent.futures import ThreadPoolExecutor
W=sys.argv[1];P='/home/tomcassidy/.local/state/popty-enhancement/prepared/';H=os.path.dirname(os.path.abspath(__file__))
T={l.split('\t')[0]:l.rstrip('\n').split('\t')[-1] for l in gzip.open(H+'/../census.tsv.gz','rt')}
SR=24000;N=512;F=np.fft.rfftfreq(N,1/SR);hi=(F>=1500)&(F<=10000);lo=(F>=80)&(F<1200)
def sp(f):
    a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,dtype='<f4').astype(float)
    return np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(np.pad(a,256),N)[::120]*np.hanning(N),axis=1))**2
cen=lambda S:(S[:,hi].sum(0)*F[hi]).sum()/S[:,hi].sum()
def one(r):
    B,A=sp(W+'/before/'+r['id']+'.mp3'),sp(P+r['id']+'.mp3');best=(-9,0)
    eb=np.log10(B.sum(1)+1e-6);ea=np.log10(A.sum(1)+1e-6)
    for lag in range(-8,9):
        p,q=eb[max(0,-lag):],ea[max(0,lag):];n=min(len(p),len(q));c=np.corrcoef(p[:n],q[:n])[0,1]
        if c>best[0]:best=(c,lag)
    l=best[1];B=B[max(0,-l):];A=A[max(0,l):];n=min(len(A),len(B));B,A=B[:n],A[:n]
    e=B[:,hi].sum(1);h=(e>2*B[:,lo].sum(1))&(e>e.max()*10**-1.5);out=[];i=0
    while i<n:
        if h[i]:
            j=i
            while j<n and h[j]:j+=1
            if j-i>=8:
                b,a=cen(B[i:j]),cen(A[i:j]);out.append((int(b),int(a),int(a-b),round(10*np.log10(A[i:j][:,hi].sum()/B[i:j][:,hi].sum()),1),round(i*.005,2)))
            i=j
        i+=1
    return r['id'],r['voice'],T.get(r['id'],''),out
R=json.load(open(W+'/check.json'))
with ThreadPoolExecutor(6) as ex:O=list(ex.map(one,R))
json.dump(O,open(W+'/hiss.json','w'))
s=sorted(((x[2],o[0][:8],o[1],o[2],x) for o in O for x in o[3]))
print(len(s),'hisses; shift Hz p10/50/90',[int(np.percentile([x[0] for x in s],p)) for p in(10,50,90)],'(before Hz, after Hz, shift, dB, at s)')
for x in s[:14]:print(*x[1:])
