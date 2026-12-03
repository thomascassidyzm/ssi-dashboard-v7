exec(open(__import__('os').path.join(__import__('os').path.dirname(__file__),'load.py')).read())
# component rows (and lego.components) whose target is not a piece of the LEGO target, or known not in LEGO known
out=[]
for l in legos.values():
    lt=' '+' '.join(ni(l['target_text'].replace('’',"'")))+' '
    lk=nz(l['known_text'])
    for p in l['basket_phrases']:
        if p['phrase_role']!='component': continue
        ct=' '+' '.join(ni(p['target_text'].replace('’',"'")))+' '
        ck=nz(p['known_text'])
        bad_t = ct.strip() and ct not in lt
        bad_k = ck and ck not in lk
        if bad_t or bad_k:
            out.append({'row':short(p),'lego':l['lego_id'],'new':l['is_new'],'lego_pair':f"{l['known_text']} = {l['target_text']}",'comp':f"{p['known_text']} = {p['target_text']}",'introduce':p.get('introduce'),'why':('target not in LEGO' if bad_t else '')+(' known not in LEGO' if bad_k else ''),
              'all_comps':[f"{q['known_text']}={q['target_text']}" for q in l['basket_phrases'] if q['phrase_role']=='component']})
json.dump(out,open('f3-raw.json','w'),ensure_ascii=False,indent=1)
print(len(out))
for o in out: print(o['row'],'new' if o['new'] else 'OLD',o['lego_pair'],'| comp',o['comp'],'|',o['why'],'| intro',o['introduce'],'| all',o['all_comps'])
