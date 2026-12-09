import kor; from rows import R
for lid,rows in R.items():
    l=kor.LEGOS[lid]; s=l['seed']
    for r,k,t in rows:
        if t is None: continue
        bad=kor.untaught(t,s); miss= l['target'].rstrip('?') not in t
        if bad or miss: print(lid,r,t,'UNTAUGHT',bad,'MISSING_LEGO' if miss else '')
