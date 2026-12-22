"""Fast measure: python m.py out.json file... (numpy venv). Same quantities as ops/621-resemble/scripts/meas.py plus artefact measures."""
import subprocess,sys,re,json,numpy as np
from concurrent.futures import ThreadPoolExecutor
SR=44100
BANDS=[(80,250),(250,1000),(1000,4000),(4000,8000),(8000,12000),(12000,16000)]
def meas(f):
    p=subprocess.run(['ffmpeg','-nostats','-i',f,'-filter_complex','[0:a]asplit[a][b];[a]ebur128=peak=true[x];[x]anullsink;[b]anull[o]','-map','[o]','-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True)
    e=p.stderr.decode();a=np.frombuffer(p.stdout,dtype='<f4').astype(float)
    I=re.findall(r'I:\s+(-?[\d.]+) LUFS',e);P=re.findall(r'Peak:\s+(-?[\d.]+) dBFS',e)
    N=2048;H=441;w=np.hanning(N);x=np.pad(a,(N//2,N//2));n=1+(len(x)-N)//H
    S=np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x,N)[::H][:n]*w,axis=1))**2
    fr=np.fft.rfftfreq(N,1/SR);t=S.sum(1);sp=t>t.max()/10**2.5
    db=lambda v:10*np.log10(v+1e-20)
    r=dict(dur=round(len(a)/SR,3),lufs=float(I[-1]) if I else None,tp=float(P[-1]) if P else None)
    i=np.flatnonzero(sp);r['speech']=round((i[-1]-i[0]+1)*H/SR,3);r['active']=round(sp.sum()*H/SR,3)
    fl=db(t);r['floor']=round(float(np.percentile(fl,10)-db(t[sp].mean())),1)
    m=S[sp].sum(0);tot=m.sum()
    for lo,hi in BANDS:r[f'{lo}-{hi}']=round(float(db(m[(fr>=lo)&(fr<hi)].sum()/tot)),1)
    # sibilance: 4-8k in its own loudest 10% of speech frames (an average can hide lost s/ch sounds)
    b=S[sp][:,(fr>=4000)&(fr<8000)].sum(1);r['sib']=round(float(db(np.percentile(b,90)/t[sp].mean())),1)
    return r
if __name__=='__main__':
    with ThreadPoolExecutor(6) as ex: rs=list(ex.map(meas,sys.argv[2:]))
    json.dump({f.split('/')[-1]:r for f,r in zip(sys.argv[2:],rs)},open(sys.argv[1],'w'))
