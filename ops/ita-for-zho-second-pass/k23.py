exec(open(__import__('os').path.join(__import__('os').path.dirname(__file__),'load.py')).read())
P=[('记住','S0232L02',r'\bricord[a]\b',r'他|她|女人|谁|人'),
   ('会发生','S0201L01',r'sarebbe successo',r'如果|本来|要是|那时'),
   ('好','S0135L02',r'\bbuon[oa]\b',r'[那这它].{0,3}好|好的'),
   ('开始','S0037L01',r'\bho cominciato\b',r'了|上个月|昨天|已经|以前'),
   ('我们','S0117L03',r'\babbiamo\b',r'了|过'),
   ('它','S0162L01',r'\bne\b',r'怎么样|关于|更多'),
   ('工作','S0197L02',r'\blavora\b',r'他|她|儿子|朋友|妈妈|爸爸|父亲|母亲'),
   ('工作','S0273L01',r'\blavoro\b',r'的工作|工作太多|很多工作|有.{0,3}工作'),
   ('高兴','S0129L01',r'\bfelic[ei]\b',r'.')]
res={}
for zh,lid,mre,cre in P:
    bad=[];ok=0
    for p in rows:
        if not p['_isnew'] or p['phrase_role']!='use': continue
        if zh in p['known_text'] and re.search(mre,p['target_text'].lower()):
            if re.search(cre,p['known_text']): ok+=1
            else: bad.append((short(p),p['known_text'],p['target_text']))
    res[lid]={'ok':ok,'bad':bad}
    print(lid,zh,'USE rows with marked form: with context',ok,'without',len(bad))
    for b in bad: print('   ',*b)
json.dump(res,open('k23-audit.json','w'),ensure_ascii=False,indent=1)
