# tile.py: does a Japanese target tile from whole taught chunks (LEGO+component targets at or before this LEGO)?
import json,re,sys,functools
S=json.load(open(sys.argv[1]))['seeds']
inv=[]  # (seed,idx,text)
for s in S:
    for l in s['legos']:
        inv.append((s['seed_number'],l['lego_index'],l['target_text']))
        for c in l.get('components') or []:
            if c.get('target'): inv.append((s['seed_number'],l['lego_index'],c['target']))
PART=set('はがをにでともへかねよの')|{'から','まで','けど','って'}
PUNCT=re.compile(r'[。？?！!、,.\s「」]')
def chunks(seed,idx):
    return {t for (n,i,t) in inv if (n,i)<=(seed,idx)}
def tiles(target,seed,idx):
    s=PUNCT.sub('',target); C=chunks(seed,idx)|PART
    byfirst={}
    for c in C:
        c2=PUNCT.sub('',c)
        if c2: byfirst.setdefault(c2[0],set()).add(c2)
    @functools.lru_cache(None)
    def f(i):
        if i==len(s): return []
        best=None
        for c in sorted(byfirst.get(s[i],()),key=len,reverse=True):
            if s.startswith(c,i):
                r=f(i+len(c))
                if r is not None:
                    cand=[c]+r
                    if best is None or len(cand)<len(best): best=cand
        return best
    r=f(0)
    if r is not None: return True,r
    # longest prefix diagnostics
    for i in range(len(s),-1,-1):
        pass
    return False,None
if __name__=='__main__':
    # stdin lines: LEGOID<TAB>target
    for line in sys.stdin:
        lid,tg=line.rstrip('\n').split('\t')[:2]
        ok,r=tiles(tg,int(lid[1:5]),int(lid[6:8]))
        sp=ok and any(len(x)==1 and x not in PART for x in r)
        print(('SPLIT ' if sp else 'OK ' if ok else 'NO ')+lid+'\t'+tg+('\t'+'|'.join(r) if r else ''))
