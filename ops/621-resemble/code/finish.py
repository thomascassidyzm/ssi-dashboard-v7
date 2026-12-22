"""Finish five clips as Popty does (same steps, served clip level) from: current raw, tau 0 raw, current raw + measured lift.
Validates against Popty own finished clip, with and without the phone warmth EQ. finish.py  (in the 769 work dir)"""
import sys,subprocess,re,numpy as np
sys.path.insert(0,"scripts");import measure as M
from concurrent.futures import ThreadPoolExecutor as X
EQ="equalizer=f=180:t=q:w=0.9:g=3,equalizer=f=3500:t=q:w=1.2:g=-1.5,highshelf=f=9000:g=-2"
def ff(a,af,o,*k):subprocess.run(["ffmpeg","-y","-v","error","-i",a,"-af",af,"-ac","1","-ar","44100",*k,o],check=True)
def fin(src,o,ref,eq,pre=""):
    t=o+".tmp.wav";ff(src,(pre+"," if pre else "")+"highpass=f=80,alimiter=limit=0.95:attack=5:release=50"+(","+EQ if eq else ""),t,"-c:a","pcm_f32le")
    g=0
    for _ in range(3):
        ff(t,f"volume={g:.2f}dB,aresample=176400,alimiter=limit=0.841:attack=1:release=50:level=false",o,"-c:a","libmp3lame","-b:a","128k");l=M.meas(o)["lufs"]
        if abs(ref-l)<.15:break
        g+=ref-l
def pcm(f):return np.frombuffer(subprocess.run(["ffmpeg","-v","error","-i",f,"-ac","1","-ar","44100","-f","f32le","-"],capture_output=True).stdout,"<f4").astype(float)
def spec(a):
    N=1024;H=441;x=np.lib.stride_tricks.sliding_window_view(np.pad(a,N//2),N)[::H]*np.hanning(N);return np.abs(np.fft.rfft(x,axis=1))**2
def dist(f,r):
    """median over speech frames of |dB difference| of the 4-8k share, and its correlation over time, after lag alignment"""
    a,b=pcm(f),pcm(r);n=1<<int(np.ceil(np.log2(len(a)+len(b))));c=np.fft.irfft(np.fft.rfft(a,n)*np.conj(np.fft.rfft(b,n)));k=int(np.argmax(c));k=k-n if k>n//2 else k
    if k>0:a=a[k:]
    else:b=b[-k:]
    m=min(len(a),len(b));A,B=spec(a[:m]),spec(b[:m]);fr=np.fft.rfftfreq(1024,1/44100);h=(fr>=4000)&(fr<8000)
    s=B.sum(1);v=s>s.max()/10**3;d=lambda S:10*np.log10(S[v][:,h].sum(1)+1e-12)
    x,y=d(A),d(B);return round(float(np.median(abs(x-y))),1),round(float(np.corrcoef(x,y)[0,1]),2),k
def one(i):
    p=f"w/five/{i}";B=p+".B.mp3";ref=M.meas(B)["lufs"];cur,t0=f"w/var/{i}.cur.wav",f"w/var/{i}.t0.wav"
    a,b=M.meas(p+".T.wav"),M.meas(cur);lift=min(8,max(0,a["4000-8000"]-b["4000-8000"]))
    fin(cur,p+".cur_noeq.mp3",ref,0);fin(cur,p+".cur_eq.mp3",ref,1);fin(t0,p+".t0_eq.mp3",ref,1);fin(t0,p+".t0_noeq.mp3",ref,0)
    fin(cur,p+".lift_eq.mp3",ref,1,f"highshelf=f=3800:t=s:w=1:g={lift:.1f}")
    m=M.meas(B);out=[f"{i} lift {lift:.1f}"]
    for n in("F","cur_eq","cur_noeq","t0_eq","t0_noeq","lift_eq"):
        g=f"{p}.{n}.mp3";r=M.meas(g);w=" ".join(f"{k} {r[k]-m[k]:+.1f}" for k in("250-1000","1000-4000","4000-8000","sib","8000-12000"))
        out.append(f"  {n:9} vs before: {w} lufs {r['lufs']-m['lufs']:+.1f} tp {r['tp']} dist4-8k,corr,lag {dist(g,B)}")
    return "\n".join(out)
with X(5) as e:print("\n".join(e.map(one,["44e6e2bd","a6870bbb","763a6244","0972553a","f1b26a11"])))
