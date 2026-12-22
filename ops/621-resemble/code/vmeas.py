import sys,json,glob,os
sys.path.insert(0,"scripts");import measure as M
from concurrent.futures import ThreadPoolExecutor as X
B=("250-1000","1000-4000","4000-8000","sib","8000-12000","floor")
for i in ["44e6e2bd","a6870bbb","763a6244","0972553a","f1b26a11"]:
    F=[f"w/five/{i}.T.wav",f"w/five/{i}.B.mp3",f"w/five/{i}.F.mp3"]+[f"w/var/{i}.{n}.wav" for n in ("cur","l05","l0","t0","denoise")]
    F=[f for f in F if os.path.exists(f)]
    with X(4) as e:R=list(e.map(M.meas,F))
    print(i,B,"lufs T",R[0]["lufs"])
    for f,r in zip(F,R):print("  ",f.split(".",1)[1].ljust(12),*[str(round(r[b]-R[0][b],1)).rjust(6) for b in B])
