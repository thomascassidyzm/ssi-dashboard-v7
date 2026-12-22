import sys,torchaudio
T=sys.argv[1]
for n in 'dan-p39 eleri-atai dan-p40 dan-S0040'.split():
    a,_=torchaudio.load(f'{T}/bench2/s-{n}.wav'); b,_=torchaudio.load(f'{T}/trace/{n}/enh.wav')
    m=min(a.shape[1],b.shape[1]); x,y=a[0,:m],b[0,:m]
    print(n,a.shape[1],b.shape[1],'peak diff %.5f corr %.5f'%((x-y).abs().max(),(x*y).sum()/((x*x).sum()*(y*y).sum())**.5))
