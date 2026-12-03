# cs #321: full-form matcher + basket view, read-only over a saved Popty GET /api/production/<course>/seeds JSON. No DB code.
import json,re,sys,unicodedata
def strip(t):
    t=unicodedata.normalize('NFD',t)
    t=''.join(ch for ch in t if unicodedata.category(ch)!='Mn' and ch!='ـ')
    return unicodedata.normalize('NFC',t)
def toks(t,course):
    t=strip(t.lower()).replace('’',"'")
    if course.startswith('ara'):
        t=re.sub('[أإآ]','ا',t)
    if course.startswith('fra'):
        t=re.sub(r"\b(d|qu|l|j|n|s|c|m|t)'",lambda m:{'d':'de ','qu':'que ','l':'le ','j':'je ','n':'ne ','s':'se ','c':'ce ','m':'me ','t':'te '}[m.group(1)],t)
    return [w for w in re.sub(r"[^\w' ]"," ",t).split() if w]
def full(lego,row,course):
    if course.startswith('zho'):
        f=lambda s:re.sub(r'[\W_]','',s)
        return f(lego) in f(row)
    a=toks(row,course); b=toks(lego,course)
    if course.startswith('ara'):
        b=[w[1:] if i==0 and len(b)>1 and w.startswith('ف') else w for i,w in enumerate(b)]
        if len(b)>2 and b[0] in ('هل','انت'): b=b[1:]   # question particle / subject pronoun: not the new form
        eq=lambda x,y: x==y or (x.startswith(y) and len(x)-len(y)<=1) or (y.startswith(x) and len(y)-len(x)<=1)
    elif course.startswith('spa'):
        eq=lambda x,y: x==y or (x.startswith(y) and x[len(y):] in ('me','te','lo','la','le','nos','los','las','les','se'))  # enclitics
    else: eq=lambda x,y:x==y
    if course.startswith('fra'): b=[w for w in b if w!='le'] if len(b)==1 else b
    return any(all(i+j<len(a) and eq(a[i+j],w) for j,w in enumerate(b)) for i in range(len(a)))
def load(path):
    d=json.load(open(path)); L={};R={}
    for s in d['seeds']:
        for l in s.get('legos') or []:
            L[l['lego_id']]=(s,l)
            for p in l.get('basket_phrases') or []: R[p['id'].split(':')[1]]=p
    return d,L,R
def played(R,lid): return sorted([p for k,p in R.items() if k.startswith(lid) and p['phrase_role'] in('build','use')],key=lambda p:p['id'])
if __name__=='__main__':
    course,path=sys.argv[1],sys.argv[2]; lids=sys.argv[3:]
    d,L,R=load(path)
    for lid in lids:
        s,l=L[lid]; rows=played(R,lid); n=sum(full(l['target_text'],p['target_text'],course) for p in rows)
        print(f"== {lid} {l['known_text']} = {l['target_text']} | seed: {s['known_text']} = {s['target_text']} | played {len(rows)} full {n} ({n*100//max(1,len(rows))}%)")
        for p in rows:
            sil=[r for r in('known','target1','target2') if not p.get(r+'_audio_id')]
            print(f"  {p['id'].split(':')[1]} {'F' if full(l['target_text'],p['target_text'],course) else '.'} {p['known_text']} / {p['target_text']}{' SILENT '+','.join(sil) if sil else ''}")
