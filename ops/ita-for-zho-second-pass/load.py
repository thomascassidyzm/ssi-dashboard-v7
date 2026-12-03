import json,re,collections
d=json.load(open(__import__('os').environ.get('LIVE_JSON','live.json')))
seeds={s['seed_number']:s for s in d['seeds']}
legos={}; rows=[]
for s in d['seeds']:
    for l in s['legos']:
        legos[l['lego_id']]=l
        for p in l['basket_phrases']:
            p['_lego']=l['lego_id']; p['_isnew']=l['is_new']; rows.append(p)
def short(p): return p['id'].split(':',1)[-1]
def nz(t): return re.sub(r'[\s，。？！、,.?!；;：:「」“”"…]+','',t or '')
def ni(t): return re.sub(r"[^\wàèéìíòóùú' ]+",' ',(t or '').lower()).split()
