#!/bin/bash
# per-file: noise floor (quietest 10% of 50ms RMS frames), speech level (loudest 30%), band levels of speech
f=$1
ffmpeg -nostdin -hide_banner -i "$f" -ac 1 -ar 48000 -f f32le - 2>/dev/null | python3 -c "
import sys,array,math
a=array.array('f');a.frombytes(sys.stdin.buffer.read())
n=2400;fr=[math.sqrt(sum(x*x for x in a[i:i+n])/n)+1e-9 for i in range(0,len(a)-n,n)]
s=sorted(fr);k=max(1,len(s)//10)
nf=20*math.log10(sum(s[:k])/k); sp=20*math.log10(sum(s[-len(s)*3//10:])/(len(s)*3//10))
print(f'{nf:.1f} {sp:.1f} {sp-nf:.1f}')"
