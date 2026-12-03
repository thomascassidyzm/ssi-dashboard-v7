# cs #321: check a plan/<course>.py against a saved live read (Popty GET /seeds JSON). Read-only, no DB code.
# Prints per kept basket: played before/after, full-form after (>=50%?), floor; per new text: ZUT clash, twin, untaught tokens, owner.
import sys,os,json,re,importlib.util
sys.path.insert(0,os.path.dirname(__file__)); from ff import load,played,full,toks
course,live=sys.argv[1],sys.argv[2]; S=os.path.join(os.path.dirname(os.path.abspath(__file__)),'own')
spec=importlib.util.spec_from_file_location('p',os.path.join(os.path.dirname(__file__),'plan',course+'.py')); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
d,L,R=load(live)
own={}
for f in os.listdir(S):
    if f.startswith('own') and f.endswith(f'.{course}.txt'):
        for x in open(os.path.join(S,f)).read().split(): own.setdefault(x,[]).append(f[3:6])
order=[]
for s in d['seeds']:
    for l in sorted(s.get('legos') or [],key=lambda l:l['lego_index']): order.append(l['lego_id'])
def ntoks(t):
    if course.startswith('zho'): return [ch for ch in re.sub(r'[\W_a-zA-Z0-9]','',t)]
    return toks(t,course)
def vocab(lid):
    v=set()
    for x in order:
        s,l=L[x]
        if l.get('is_new') is False and x!=lid: pass
        v|=set(ntoks(l['target_text']))
        for c in (l.get('components') or []): v|=set(ntoks(c.get('target') or ''))
        if x==lid: break
    return v
def taughtok(w,v):
    if w in v: return True
    if course.startswith('ara'):
        cands=[w]+[w[len(p):] for p in ('وال','بال','لل','فال','ال','و','ب','ل','ف') if w.startswith(p) and len(w)-len(p)>=2]
        cands+= [c2[:-k] for c2 in list(cands) for k in (1,2,3) if len(c2)-k>=2]
        return any(c in v or ('ال'+c) in v for c in cands)
    if course.startswith(('spa','fra')): return any(w.startswith(x) and len(x)>=4 and len(w)-len(x)<=4 for x in v)
    return False
known_map={}; tgt_set={}
for k,p in R.items():
    if p['phrase_role'] in('build','use'):
        known_map.setdefault(p['known_text'].strip().lower().rstrip('?.!'),set()).add(' '.join(ntoks(p['target_text'])))
        tgt_set.setdefault(' '.join(ntoks(p['target_text'])),[]).append(k)
state={}  # lid -> dict rowid->(known,target)
def B(lid):
    if lid not in state: state[lid]={p['id'].split(':')[1]:(p['known_text'],p['target_text']) for p in played(R,lid)}
    return state[lid]
legot={}; addn={}; flags=[]
for op in m.P:
    a=op[0]
    if a=='lego': legot[op[1]]=op[3]; B(op[1]); continue
    if a=='add':
        lid=op[1]; addn[lid]=addn.get(lid,0)+1; B(lid)[f'{lid}+{addn[lid]}']=(op[2],op[3]); rid=f'{lid}+{addn[lid]}'
    else:
        rid=op[1]; lid=rid[:8]; b=B(lid)
        if rid not in b: flags.append(f'!! {rid} not live/played'); continue
        if rid in own: flags.append(f'!! {rid} OWNED by {own[rid]}')
        if a=='del': del b[rid]; continue
        b[rid]=(op[2],op[3] if a=='edit' else b[rid][1])
    if a in('edit','add'):
        k,t=op[2],op[3]; nk=k.strip().lower().rstrip('?.!'); nt=' '.join(ntoks(t))
        clash=known_map.get(nk,set())-{nt}
        if clash: flags.append(f'ZUT {rid} "{k}" also -> {clash}')
        tw=[x for x in tgt_set.get(nt,[]) if x!=rid]
        if tw: flags.append(f'TWIN {rid} {t} = {tw}')
        v=vocab(lid); ut=[w for w in ntoks(t) if not taughtok(w,v)]
        if ut: flags.append(f'untaught? {rid} {ut}')
        known_map.setdefault(nk,set()).add(nt); tgt_set.setdefault(nt,[]).append(rid)
tot_new=0
for lid in sorted(set(list(state)+[x for x in sys.argv[3:]])):
    b=B(lid); lt=legot.get(lid,L[lid][1]['target_text'])
    before=played(R,lid); fb=sum(full(L[lid][1]['target_text'],p['target_text'],course) for p in before)
    fa=sum(full(lt,t,course) for k,t in b.values())
    ok='OK' if fa*2>=len(b) else 'BELOW 50%'
    print(f'{lid} {L[lid][1]["known_text"]} = {lt}: {fb}/{len(before)} -> {fa}/{len(b)} {ok}{" FLOOR" if len(b)<5 else ""}')
    for k,(kn,t) in b.items():
        if '+' in k or k in [o[1] for o in m.P if o[0]=='edit']: print(f'   {k} {"F" if full(lt,t,course) else "."} {kn} / {t}')
print('\n'.join(flags) or 'no flags')
