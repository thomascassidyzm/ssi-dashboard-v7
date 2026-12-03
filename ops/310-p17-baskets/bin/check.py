import sys,os,importlib.util,json; sys.path.insert(0,os.path.dirname(__file__)); from lib import C
c=sys.argv[1]; K=C(c); S=os.environ['CS_SCRATCH']
spec=importlib.util.spec_from_file_location('p',f'{S}/plan/{c}.py'); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
row={r['id'].split(':')[-1]:r for v in K.B.values() for r in v}
alltgt={}
for v in K.B.values():
    for r in v:
        if r['phrase_role'] in('build','use'): alltgt.setdefault(r['known_text'].strip().lower().rstrip('?'),set()).add(r['target_text'].strip().lower().rstrip('?'))
tot=0; out=[]
for t in m.P:
    rid,act,nk,nt=t[:4]
    if act=='lego':
        ch=len(nt)*3; tot+=ch; out.append((rid,act,nk,nt,ch,'')); print(rid,'LEGO',nt,ch); continue
    r=row.get(rid)
    if not r: print('!! missing',rid); continue
    lid=rid[:8]; own=K.own.get(rid); note=[]
    if own: note.append('OWNED '+','.join(own))
    ch=0
    if act=='edit':
        ut=K.untaught(lid,nt); ukn=[w for w in K.untaught(lid,nk,'known') if w not in ('the','a','to','that','i','you','is','was')]
        if ut: note.append(f'UNTAUGHT {ut}')
        if ukn: note.append(f'known-new {ukn}')
        zut=alltgt.get(nk.strip().lower().rstrip('?'),set())-{nt.strip().lower().rstrip('?')}
        if zut: note.append(f'ZUT? {zut}')
        ch=len(nt)*2+(len(nk) if nk!=r['known_text'] else 0)
    elif act=='known':
        ch=len(nk)
    if not own: tot+=ch
    out.append((rid,act,nk,nt,ch,'; '.join(note)))
    print(rid,act,'|',r['known_text'],'/',r['target_text'],'->',nk,'/',nt,ch,' '.join(note))
print('TOTAL chars',tot)
json.dump(out,open(f'{S}/plan/{c}.checked.json','w'),ensure_ascii=False)
