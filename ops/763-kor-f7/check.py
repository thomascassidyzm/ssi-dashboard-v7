import kor,rows
def run(show=True):
  out={}
  for lid,(d,new) in rows.R.items():
    l=kor.LEGOS[lid]; s=l['seed']; ids={p['id'].replace('kor_for_eng:','')[8:]:p for p in l['phrases']}
    dels=d.split(); assert all(x in ids for x in dels)
    kept=[p for k,p in ids.items() if k not in dels and p['type'] in('build','use')]
    nb=sum(p['type']=='build' for p in kept)+sum(r=='B' for r,_,_ in new); nu=sum(p['type']=='use' for p in kept)+sum(r=='U' for r,_,_ in new)
    pr=[(t,kor.untaught(t,s)) for r,k,t in new if kor.untaught(t,s)]+[('NOLEGO',t) for r,k,t in new if l['target'] not in t]
    tg=[p['target'] for p in kept]+[t for _,_,t in new]; kn=[p['known'] for p in kept]+[k for _,k,_ in new]
    dup=[t for t in set(tg) if tg.count(t)>1]+[k for k in set(kn) if kn.count(k)>1]
    out[lid]=(len(dels),len(kept),nb,nu)
    if show and (pr or dup or nb<4 or nu<5): print(lid,'B',nb,'U',nu,pr,'DUP',dup)
  return out
if __name__=='__main__': run()
