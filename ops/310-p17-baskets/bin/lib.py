import json,os,re,unicodedata
S=os.environ['CS_SCRATCH']
def norm(t):
    t=t.lower().replace("’","'")
    return [w for w in re.sub(r"[^\w' ]"," ",t).split() if w]
def strip_marks(w): return ''.join(ch for ch in unicodedata.normalize('NFD',w) if unicodedata.category(ch)!='Mn')
class C:
    def __init__(s,c):
        s.c=c; s.d=json.load(open(f'{S}/{c}.dump.json'))
        s.B=json.load(open(f'{S}/{c}.baskets.json'))
        s.L={}; s.order=[]; s.seed={}
        for sd in s.d['seeds']:
            s.seed[sd['n']]=sd
            for l in sd['legos']: s.L[l['id']]=(sd,l); s.order.append(l['id'])
        own={}
        for j in (f'304.{c}','306' if c.startswith('deu') else 'x','307' if c=='spa_mx_for_eng' else 'x',f'308.{c}','309'):
            p=f'{S}/own{j}.txt'
            if os.path.exists(p):
                for x in open(p).read().split(): own.setdefault(x,[]).append(j)
        s.own=own
    def vocab(s,lid,side='target'):
        v=set()
        for x in s.order:
            sd,l=s.L[x]
            v|=set(norm(l[side]))
            for r in s.B.get(x,[]):
                if r['phrase_role']=='component': v|=set(norm(r['target_text' if side=='target' else 'known_text']))
            if x==lid: break
        return v
    def untaught(s,lid,text,side='target'):
        v=s.vocab(lid,side); return [w for w in norm(text) if w not in v]
    def first(s,w,side='target'):
        for x in s.order:
            sd,l=s.L[x]
            if w in norm(l[side]): return f"{x} {l['known']}={l['target']}"
        return None
    def rows_with(s,phrase,side='target'):
        p=' '.join(norm(phrase)); out=[]
        for lid,rows in s.B.items():
            for r in rows:
                if r['phrase_role'] in('build','use') and (' '+p+' ') in (' '+' '.join(norm(r['target_text' if side=='target' else 'known_text']))+' '):
                    out.append(r['id'].split(':')[-1])
        return out
