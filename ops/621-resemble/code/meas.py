import subprocess,sys,re,array,math,json
def pcm(f,af=None):
    c=['ffmpeg','-v','error','-i',f]+(['-af',af] if af else[])+['-ac','1','-ar','48000','-f','s16le','-']
    if af is None: pass
    a=array.array('h');b=subprocess.run(c,capture_output=True).stdout;a.frombytes(b[:len(b)//2*2]);return a
def frames(a,n=960): return [sum(x*x for x in a[i:i+n])/n for i in range(0,len(a)-n+1,n)]
db=lambda p:10*math.log10(p/32768**2) if p>0 else -120
BANDS=[('80-250',80,250),('250-1k',250,1000),('1-4k',1000,4000),('4-8k',4000,8000),('8-12k',8000,12000),('12-16k',12000,16000),('16-20k',16000,20000)]
def meas(f):
    a=pcm(f);fr=frames(a)
    if not fr:return None
    # speech = frames within 25 dB of the loudest; floor = 10th percentile frame
    top=max(fr);idx=[i for i,p in enumerate(fr) if p>top/10**2.5]
    sp=sum(fr[i] for i in idx)/len(idx);s=sorted(fr);floor=s[len(s)//10]
    r={'dur':round(len(a)/48000,2),'speech':round(db(sp),1),'floor':round(db(floor),1),'peak':round(20*math.log10(max(1,max(abs(x) for x in a))/32768),1)}
    r['snr']=round(r['speech']-r['floor'],1)
    e=subprocess.run(['ffmpeg','-nostats','-i',f,'-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr
    m=re.findall(r'I:\s+(-?[\d.]+) LUFS',e);r['lufs']=float(m[-1]) if m else None
    for n,lo,hi in BANDS:
        g=frames(pcm(f,f'highpass=f={lo}:p=2,highpass=f={lo}:p=2,lowpass=f={hi}:p=2,lowpass=f={hi}:p=2'))
        r[n]=round(db(sum(g[i] for i in idx if i<len(g))/len(idx))-r['speech'],1)
    return r
if __name__=='__main__':
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(6) as ex:
        for f,r in zip(sys.argv[1:],ex.map(meas,sys.argv[1:])): print(f.split('trace/')[-1],json.dumps(r),flush=True)
