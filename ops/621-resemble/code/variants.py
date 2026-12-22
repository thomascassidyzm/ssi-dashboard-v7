"""Make raw Resemble results at other settings for chosen takes (enhancer's venv python, CPU, 1 thread, seed as serve.py).
  variants.py <outdir> <name=lambd,tau | denoise> ... -- <trimmed.wav>..."""
import sys,os,random,time,numpy as np,torch,torchaudio
from pathlib import Path
from resemble_enhance.enhancer.inference import load_enhancer,enhance,denoise
O=Path(sys.argv[1]);k=sys.argv.index('--');V=sys.argv[2:k];F=sys.argv[k+1:]
MD=Path(sys.prefix).parent/'model';torch.set_num_threads(1);O.mkdir(exist_ok=True,parents=True)
random.seed(0);np.random.seed(0);torch.manual_seed(0);load_enhancer(MD,'cpu');S=(random.getstate(),np.random.get_state(),torch.get_rng_state())
for v in V:
    n,_,a=v.partition('=')
    for f in F:
        o=O/(Path(f).name.split('.')[0]+'.'+n+'.wav')
        if o.exists():continue
        random.setstate(S[0]);np.random.set_state(S[1]);torch.set_rng_state(S[2]);t=time.time()
        with torch.inference_mode():
            w,r=torchaudio.load(f);w=w.mean(0)
            if n=='denoise':w,r=denoise(dwav=w,sr=r,device='cpu',run_dir=MD)
            else:
                l,u=map(float,a.split(','));w,r=enhance(dwav=w,sr=r,device='cpu',run_dir=MD,nfe=64,solver='midpoint',lambd=l,tau=u)
        torchaudio.save(str(o),w[None],r);print(o.name,round(time.time()-t,1),flush=True)
