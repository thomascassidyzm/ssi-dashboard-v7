# ops.json -> edit-batch bodies + expected undo. Offline; reads the dump only. Batches keep one LEGO whole.
import json,collections,re,copy
L=json.load(open('live.json'));O=json.load(open('ops-go.json'));C='hin_for_eng:'
P={p['id'][len(C):]:p for p in L['phrases']};G={l['lego_id']:l for l in L['legos']};S={s['seed_number']:s for s in L['seeds']}
try:
    LS=json.load(open('live_seeds.json')); LS=LS if isinstance(LS,list) else LS.get('seeds',[])
    for s in LS: S[s['seed_number']]={**S[s['seed_number']],**s}
except Exception as e: print('live seeds',e)
warn=[];groups=collections.OrderedDict();links=[];undo=[]
used=set(P);pos=collections.defaultdict(set)
for k,p in P.items(): pos[k[:8]].add(p['position'])
def rom(o,cur,n):
    r=o.get('r') or ''
    if n>300 and not (cur and cur.get('target_text_roman')): return None
    if '<<' in r: warn.append(('roman gap',o['id'],r)); return None
    return r or None
def comps(o): return [dict(zip(('known','target'),c.split('=',1))) for c in o['comp'].split(';')] if o.get('comp') else None
def add(g,op): groups.setdefault(g,[]).append(op)
order={'reword':1,'row takes seed sentence, seed clips':1,'delete':0,'seed sentence':0,'LEGO delete':3}
for o in sorted(O,key=lambda o:(0 if o['k'].startswith('seed') else 1,o['id'][:8] if o['id'][0]=='S' else o['id'],order.get(o['k'],2))):
    k=o['k'];i=o['id']
    if k=='seed sentence':
        n=int(i.split()[1]);r=S[n];st={}
        if o['nk']!=o['ok']: st['known_text']=o['nk']
        if o['nt']!=o['ot']:
            st['target_text']=o['nt'];rr=rom(o,r,n)
            if rr: st['target_text_roman']=rr
        ex={'known_text':r['known_text'],'target_text':r['target_text']}
        if (ex['known_text'],ex['target_text'])!=(o['ok'],o['ot']): warn.append(('before differs',i,ex))
        add(i,{'op':'seed.update','seed_number':n,'set':st,'expect':ex}); undo.append({'op':'seed.update','seed_number':n,'set':{**{c:r.get(c) for c in st},**{a:r.get(a) for a in('known_audio_id','target1_audio_id','target2_audio_id')}},'restore':True}); continue
    lid=i[:8];n=int(i[1:5]);li=int(i[6:8])
    if k.startswith('LEGO relabel') or k=='LEGO delete':
        r=G[i]
    elif k in('reword','delete') or k.startswith('row takes'): r=P.get(i)
    else: r=None
    if k in('reword','delete','LEGO delete') or k.startswith(('row takes','LEGO relabel')):
        if r is None: warn.append(('missing row',i,k)); continue
        if (r['known_text'],r['target_text'])!=(o['ok'],o['ot']): warn.append(('before differs',i,r['known_text'],r['target_text']))
        ex={'known_text':r['known_text'],'target_text':r['target_text']}
    if k=='delete': add(lid,{'op':'phrase.delete','phrase_id':C+i,'expect':ex}); undo.append({'op':'phrase.insert','row':r}); continue
    if k=='LEGO delete': add(lid,{'op':'lego.delete','lego_id':i,'cascade_phrases':True,'expect':ex}); undo.append({'op':'lego.insert','row':r}); continue
    if k in('reword',) or k.startswith(('row takes','LEGO relabel')):
        st={}
        if o['nk']!=o['ok']: st['known_text']=o['nk']
        if o['nt'] and o['nt']!=o['ot']:
            st['target_text']=o['nt'];rr=rom(o,r,n)
            if rr: st['target_text_roman']=rr
            elif r.get('target_text_roman'): warn.append(('stale roman',i))
        isL=k.startswith('LEGO')
        if isL:
            c=comps(o)
            if c:
                if ''.join(x['target'] for x in c).replace(' ','')!=o['nt'].replace(' ',''): warn.append(('components do not tile',i,c,o['nt']))
                st['components']=c
                if r['type']!='M': st['type']='M'
            if 'flag off' in k: st['is_new']=False
        if not st: warn.append(('no change',i,k)); continue
        op={'op':'lego.update','lego_id':i} if isL else {'op':'phrase.update','phrase_id':C+i}
        add(lid,{**op,'set':st,'expect':ex})
        cols=list(st)+['known_audio_id','target1_audio_id','target2_audio_id']+(['presentation_audio_id'] if isL else [])
        undo.append({**op,'set':{c:r.get(c) for c in cols},'restore':True})
    elif k=='new LEGO':
        add(lid,{'op':'lego.insert','row':{'seed_number':n,'lego_index':li,'type':'M','is_new':True,'known_text':o['nk'],'target_text':o['nt'],'components':comps(o),'target_text_roman':rom(o,None,n),'status':'draft'}});undo.append({'op':'lego.delete','lego_id':i,'cascade_phrases':True})
    else:
        if len(i)==9 and i[8] in 'CBU': i+='+'
        if i.endswith('+'):
            j=1
            while i[:-1]+'%02d'%j in used: j+=1
            i=i[:-1]+'%02d'%j
        if i in used and i in P: warn.append(('id taken',i,k)); continue
        used.add(i);role={'C':'component','B':'build','U':'use'}[i[8]]
        q=max(pos[lid] or {0})+1;pos[lid].add(q)
        add(lid,{'op':'phrase.insert','row':{'id':C+i,'seed_number':n,'lego_index':li,'position':q,'phrase_role':role,'known_text':o['nk'],'target_text':o['nt'],'target_text_roman':rom(o,None,n),'word_count':len(o['nt']),'lego_count':1,'lego_position':'middle','introduce':True,'status':'draft','connected_lego_ids':[],'metadata':{'buildup':'component','component_index':int(i[9:])-1} if role=='component' else {'format':'build_use'}}})
        undo.append({'op':'phrase.delete','phrase_id':C+i})
    if 'seed clips' in k or 'LEGO clips' in k:
        s=S[n] if 'seed clips' in k else G[lid]
        if (s['known_text'].rstrip('.'),s['target_text'].rstrip('।'))!=(o['nk'].rstrip('.'),o['nt'].rstrip('।')): warn.append(('clip words differ',i,s['known_text'],o['nk'],s['target_text'],o['nt']))
        for a in('known','target1','target2'):
            v=s.get(a+'_audio_id')
            if v: links.append({'op':'audio.link','target':'phrase','phrase_id':C+i,'slot':a,'audio_id':v})
            else: warn.append(('no clip to reuse',i,a))
# components play first: existing build/use rows move up by k (highest first, (lego, position) is unique), then components take the gap
extra=0
for g,ops in groups.items():
    ci=[o for o in ops if o['op']=='phrase.insert' and o['row']['phrase_role']=='component']
    if not ci: continue
    gone={o['phrase_id'] for o in ops if o['op']=='phrase.delete'}
    rows=[p for k,p in P.items() if k[:8]==g and p['id'] not in gone]
    old=[p for p in rows if p['phrase_role']=='component'];rest=sorted([p for p in rows if p['phrase_role']!='component'],key=lambda p:-p['position'])
    base=max([p['position'] for p in old] or [0]);k=len(ci)
    lo=min([p['position'] for p in rest] or [999]);shift=max(0,base+k+1-lo)
    upd={o['phrase_id']:o for o in ops if o['op']=='phrase.update'};mv=[]
    for p in rest:
        o=upd.pop(p['id'],None)
        if shift:
            if not o:
                o={'op':'phrase.update','phrase_id':p['id'],'set':{},'expect':{'known_text':p['known_text'],'target_text':p['target_text']}};extra+=1
                undo.append({'op':'phrase.update','phrase_id':p['id'],'set':{},'restore':True})
            o['set']['position']=p['position']+shift
            next(u for u in undo if u.get('phrase_id')==p['id'])['set']['position']=p['position']
        if o: mv.append(o)
    for n,o in enumerate(ci,1): o['row']['position']=base+n
    top=max([p['position']+shift for p in rest] or [base+k])
    ins=[o for o in ops if o['op']=='phrase.insert' and o not in ci]
    for n,o in enumerate(ins,1): o['row']['position']=top+n
    groups[g]=[o for o in ops if o['op']=='phrase.delete']+[o for o in ops if o['op'].startswith('lego')]+mv+list(upd.values())+ci+ins
print('position-only ops',extra)
# replay positions against the unique (lego, position) rule
now={k:p['position'] for k,p in P.items()}
for g,ops in groups.items():
    for o in ops:
        if o['op']=='lego.delete':
            for k in [k for k in now if k[:8]==o['lego_id']]: del now[k]
            continue
        k=(o.get('phrase_id') or o.get('row',{}).get('id') or '')[len(C):]
        if o['op']=='phrase.delete': del now[k]; continue
        v=o['row']['position'] if o['op']=='phrase.insert' else o.get('set',{}).get('position')
        if o['op'].startswith('phrase') and v is not None:
            hit=[x for x,y in now.items() if x[:8]==k[:8] and y==v and x!=k]
            if hit: warn.append(('position clash',k,v,hit))
            now[k]=v
    for g2 in [g]:
        cs=[now[k] for k in now if k[:8]==g2 and k[8]=='C'];ot=[now[k] for k in now if k[:8]==g2 and k[8]!='C']
        if cs and ot and max(cs)>min(ot): warn.append(('component plays late',g2))
B=[];cur=[]
def size(g): return len(groups[g])
for g in groups:
    if size(g)>25: warn.append(('group over 25',g,size(g)))
    if cur and len(cur)+size(g)>25: B.append(cur);cur=[]
    cur=cur+groups[g]
B.append(cur)
for j,b in enumerate(B,1): json.dump({'ops':b},open(f'batches/batch-{j:02d}.json','w'),ensure_ascii=False,indent=1)
json.dump({'ops':links},open('batches/links.json','w'),ensure_ascii=False,indent=1)
json.dump({'note':'before-state from the dump, reverse order; the route also returns its own undo per event','ops':undo[::-1]},open('batches/undo-planned.json','w'),ensure_ascii=False,indent=1)
print(len(B),[len(b) for b in B],sum(map(len,B)),'links',len(links),'undo',len(undo))
print(collections.Counter(x['op'] for b in B for x in b))
for w in warn: print(w)
