# cs #321: plan/<course>.py -> plan/<course>.json with insert ids assigned from a saved live read. Read-only, no DB code.
import sys,os,json,re,importlib.util
sys.path.insert(0,os.path.dirname(__file__)); from ff import load
course,live=sys.argv[1],sys.argv[2]; H=os.path.dirname(os.path.abspath(__file__))
spec=importlib.util.spec_from_file_location('p',f'{H}/plan/{course}.py'); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
d,L,R=load(live); nxt={}; ops=[]
for op in m.P:
    a=op[0]
    if a=='add':
        lid=op[1]
        if lid not in nxt: nxt[lid]=max([int(k[9:]) for k in R if k.startswith(lid+'U')]+[0])+1
        rid=f'{lid}U{nxt[lid]:02d}'; nxt[lid]+=1
        assert rid not in R, rid
        ops.append({'action':'add','id':rid,'lego':lid,'known':op[2],'target':op[3]})
    elif a=='del': ops.append({'action':'del','id':op[1],'expect':{'known':R[op[1]]['known_text'],'target':R[op[1]]['target_text']}})
    elif a=='edit': ops.append({'action':'edit','id':op[1],'known':op[2],'target':op[3],'expect':{'known':R[op[1]]['known_text'],'target':R[op[1]]['target_text']}})
    elif a=='known': ops.append({'action':'known','id':op[1],'known':op[2],'target':R[op[1]]['target_text'],'expect':{'known':R[op[1]]['known_text'],'target':R[op[1]]['target_text']}})
    elif a=='lego':
        l=L[op[1]][1]; ops.append({'action':'lego','id':op[1],'known':op[2],'target':op[3],'expect':{'known':l['known_text'],'target':l['target_text']},'components':l.get('components')})
json.dump({'course':course,'ops':ops},open(f'{H}/plan/{course}.json','w'),ensure_ascii=False,indent=1)
print(course,len(ops),'ops', {a:sum(o['action']==a for o in ops) for a in ('add','edit','del','known','lego')})
