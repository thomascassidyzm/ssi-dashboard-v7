import json,re,sys,collections
d=json.load(open(sys.argv[1])); out=sys.argv[2]
L={(l['seed_number'],l['lego_index']):l for l in d['legos']}
basket=collections.defaultdict(list)
for p in d['phrases']: basket[(p['seed_number'],p['lego_index'])].append(p)
def nes(t): return re.sub(r'[\s¿?¡!.,]+',' ',(t or '').lower()).strip()
def nzh(t): return re.sub(r'[\s。？?！!，,.¿]+','',t or '')
def drop(t):
    n=re.sub(r'\s+aquí(?=[\s?.!,]|$)','',t)
    return n
# overrides: key (seed,lego,pos) -> dict(cls, es, zh, amb, note, rw)
O={}
def o(s,l,p,**k): O[(s,l,p)]=k
# DROP class, hand-read
o(156,1,7,cls='AMBIGUOUS',es=None,zh='下个月我可以在这里吗？',note='来 = "come", but venir is first taught at seed 167, so it cannot be used here (P1/K14). Keep the Spanish and make the Chinese say 在这里.')
o(156,1,9,cls='AMBIGUOUS',es=None,zh='你下个月能在这里吗？',note='Same as row above: 来 = "come", venir is untaught until seed 167. Keep the Spanish, make the Chinese say 在这里.')
o(181,3,8,cls='AMBIGUOUS',es=None,zh='我的朋友们在这里',note='都来了 = "have all come", which implies here. Default: keep the Spanish, make the Chinese say 在这里 (todos is not in the Spanish, so 都 goes too).')
o(196,1,4,cls='AMBIGUOUS',es=None,zh='我儿子今天在这里',note='来了 = "has come", which implies here. Default: keep the Spanish, make the Chinese say 在这里 (vino is untaught until seed 414).')
o(181,4,5,amb=True,note='不见了 = "gone/missing". "mis llaves no están" is natural Spanish for that.')
o(194,2,8,amb=True,note='不见了 = "gone/missing". "el dinero no está" is natural Spanish for that.')
o(217,2,5,es='estaba en casa el domingo',rw=True,note='The Chinese says 在家 "at home". casa is taught at seed 94.')
o(219,2,5,es='es la televisión',rw=True,note='"es televisión" alone is unnatural; the smallest fix adds la.')
o(244,1,8,es='he hecho mucho en poco tiempo',rw=True,note='Dropping aquí leaves "he hecho en poco tiempo", which is missing its object. mucho (seed 88) restores it, matching 做了这么多 roughly.')
o(246,1,6,es='DELETE',note='The Spanish is "I thought it was quite good before?", which is not what 你觉得挺好的吗 says. A correct form needs crees (taught at 255). Delete (K15).')
o(262,1,4,es='¿estabas hablando con ese hombre ayer?',rw=True,note='吗 makes it a question; the Spanish was a statement. The question marks are added.')
o(262,1,8,es='¿estabas hablando conmigo ayer?',rw=True,note='吗 makes it a question; the Spanish was a statement. The question marks are added.')
o(274,1,4,es='¿tienes que irte en unos días?',rw=True,note='吗 makes it a question; the Spanish was a statement. The question marks are added.')
# THERE (那里) rows: allí untaught before S0289L02
o(258,1,4,cls='THERE',es='¿qué es esa cosa azul de ahí?',zh=None,note='The Chinese 那边 is already said by "de ahí" (the LEGO). The trailing aquí was extra, so it is dropped.')
o(289,1,4,cls='THERE',es=None,zh='我想知道她今天下午会不会在这里',note='allí is taught by the NEXT LEGO of this seed (S0289L02), so it cannot be used under L01 (P2: no later sibling). Keep the Spanish and make the Chinese say 这里. The alternative is moving the row under L02 with allí.')
o(213,1,3,cls='THERE',es=None,zh='你以前在这里过得开心吗',note='The Chinese says 那里. allí is untaught until S0289L02 (P1/K14), so the Chinese becomes 这里 and keeps the Spanish. 以前 is added so the Chinese also says the "antes" in the Spanish. Without it, 你在这里过得开心吗 would point at two Spanish forms in this basket (#4).')
# KEEP rows that still change
o(276,1,4,cls='KEEP',es='puedo quedarme aquí un poco más',note='Keep the first aquí (这里). The second, doubled aquí at the end is dropped.')
o(135,1,6,cls='KEEP',note='KEEP aquí. Seen but not fixed: "ir aquí" should be "venir aquí" (来这里).')
ROWS=[]
def other(zh,es):
    f=[]
    if re.search(r'\bdesde antes\b',es) and not re.search('以前|从|之前',zh): f.append('"desde antes" has no Chinese')
    elif re.search(r'\bantes\b',es) and not re.search('以前|之前|从前|先|以后|再',zh): f.append('"antes" has no Chinese')
    if re.search(r'\bhoy\b',es) and '今天' not in zh: f.append('"hoy" has no Chinese')
    if re.search(r'\banoche\b',es) and not re.search('昨晚|昨天晚上',zh): f.append('"anoche" has no Chinese')
    return f
for kind,items in (('phrase',d['phrases']),('lego',d['legos']),('seed',d['seeds'])):
    for p in items:
        es=p['target_text'] or ''
        if not re.search(r'aqu[ií]',es,re.I): continue
        zh=p['known_text'] or ''
        s=p['seed_number']; li=p.get('lego_index'); pos=p.get('position')
        k=O.get((s,li,pos),{}) if kind=='phrase' else {}
        base='KEEP' if re.search('这里|这儿|这边|这附近',zh) else 'THERE' if re.search('那里|那儿|那边',zh) else 'DROP'
        cls=k.get('cls',base)
        r=dict(kind=kind,seed=s,lego=li,pos=pos,role=p.get('phrase_role') or kind,zh=zh,es=es,cls=cls,amb=k.get('amb',False) or cls=='AMBIGUOUS',rw=k.get('rw',False),note=k.get('note',''),new_es=es,new_zh=zh,id=p.get('id'))
        if cls=='DROP':
            r['new_es']=k.get('es') or drop(es)
            if not r['note']: r['note']='No 这里/那里 in the Chinese: aquí dropped.'
        elif cls=='THERE':
            if 'es' in k and k['es']: r['new_es']=k['es']
            if (s,li,pos)!=(258,1,4):
                r['new_zh']=k.get('zh') or zh.replace('那里','这里')
                r['alt_es']=es.replace('aquí','allí')
                if not r['note']: r['note']='The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish.'
        elif cls=='AMBIGUOUS':
            if k.get('zh'): r['new_zh']=k['zh']
        else:
            if k.get('es'): r['new_es']=k['es']
            if not r['note']: r['note']='The Chinese has 这里/这附近: keep.'
        r['other']=other(zh,es) if kind=='phrase' else []
        lg=L.get((s,li))
        r['lego_txt']=f"{lg['known_text']}|{lg['target_text']}" if lg and kind=='phrase' else ''
        ROWS.append(r)
# duplicate check within basket
for r in ROWS:
    if r['kind']!='phrase' or (r['new_es']==r['es'] and r['new_zh']==r['zh']) or r['new_es']=='DELETE': r['dup']='';continue
    sib=[]
    for q in basket[(r['seed'],r['lego'])]:
        if q['id']==r['id']: continue
        qr=next((x for x in ROWS if x['id']==q['id']),None)
        qes=qr['new_es'] if qr else q['target_text']; qzh=qr['new_zh'] if qr else q['known_text']
        if nes(qes)==nes(r['new_es']):
            sib.append(('DUP' if nzh(qzh)==nzh(r['new_zh']) else 'TWIN',q['position'],qzh,qes))
    r['dup']='; '.join(f"{'becomes duplicate of' if t=='DUP' else 'Spanish twin of'} #{p} ({z} | {e})" for t,p,z,e in sib)
    if any(t=='DUP' for t,*_ in sib): r['dupcls']='DUP'
    elif sib: r['dupcls']='TWIN'
json.dump(ROWS,open(out,'w'),ensure_ascii=False,indent=0)
c=collections.Counter(r['cls'] for r in ROWS); print(c, collections.Counter(r['kind'] for r in ROWS))
print('amb',sum(r['amb'] for r in ROWS),'rw',sum(r['rw'] for r in ROWS))
print('dups',[ (r['seed'],r['lego'],r['pos'],r['dup']) for r in ROWS if r.get('dup')])
ch=[r for r in ROWS if r['new_es']!=r['es'] and r['new_es']!='DELETE']
print('spanish changed',len(ch),'chars x2',2*sum(len(r['new_es']) for r in ch))
zc=[r for r in ROWS if r['new_zh']!=r['zh']]; print('zh changed',len(zc),'zh chars',sum(len(r['new_zh']) for r in zc))
alt=[r for r in ROWS if r.get('alt_es')]; print('alt allí rows',len(alt),'chars x2',2*sum(len(r['alt_es']) for r in alt))
print('other faults',sum(bool(r['other']) for r in ROWS))
print('deletes',[ (r['seed'],r['lego'],r['pos']) for r in ROWS if r['new_es']=='DELETE'])
