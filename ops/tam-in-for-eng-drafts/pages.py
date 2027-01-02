"""Makes the reader's pages from sentences.txt and questions.json: one page of questions, then the sentences in short sets.
python3 pages.py <out dir> [--internal]  writes one request body per page for the command surface's /api/review-page."""
import json,os,sys
import build as b
out=sys.argv[1];internal='--internal' in sys.argv
R=b.load();Q=json.load(open(b.P('questions.json')));ch=json.load(open(b.P('choices.json')))
en={int(x):y.strip() for x,y in (l.split(' | ',1) for l in open(b.P('english-001-279.txt')))}
uses={n:b.names(r['t'])+r['tags'] for n,r in R.items()}
no={q['k']:i+1 for i,q in enumerate(Q)}
loose={u for v in uses.values() for u in v}-set(no); assert not loose,loose
def other(q):
    c=dict(ch);c[q['k']]='A' if ch.get(q['k'])=='B' else 'B'
    return b.render(R[q['n']]['t'],c)
qi=[]
for q in Q:
    c=sum(q['k'] in v for v in uses.values()); assert q['k'] in uses[q['n']],q
    cur=q.get('p') or b.render(R[q['n']]['t'],ch);o=q.get('o!') or [x for x in [other(q)] if x!=cur]+q.get('o',[])+q.get('o+',[])
    lead='The English word, or the Tamil one? Which would people in Chennai say? ' if q.get('w') else q['g']+' '
    qi.append(dict(id='q-'+q['k'],source=f"{no[q['k']]}. {q['t']}\n{en[q['n']]}",proposed=cur,note=lead+f"Your answer is used in {c} sentence{'s' if c>1 else ''}.",**({'options':o} if o else {})))
def sent(n):
    r=R[n];g=[q for q in Q if q['k'] in uses[n]]
    note=[r['note']] if r['note'] else []
    if g: note.append('If nothing else is wrong, press Accept. These are asked on the questions page: '+', '.join(f"{no[q['k']]} ({q['t'].replace('Word choice: ','')})" for q in g)+'.')
    return dict(id=f's{n}',source=f'{n}. {en[n]}',proposed=b.render(r['t'],ch),**({'note':' '.join(note)} if note else {}),**({'options':[r['alt']]} if r['alt'] else {}))
sets=[(1,33),(34,80),(81,115),(116,149),(150,192),(193,235),(236,279)]
P=[('Chennai Tamil: start here. Questions to answer once. The first 4 matter most. Accept the Tamil in bold, tap another way, or write your own. Press Submit at the end.',qi)]
P+=[(f'Chennai Tamil: sentences {a} to {z}. Would a polite person in Chennai say this? Accept, or write your own wording. Press Submit at the end.',[sent(n) for n in sorted(R) if a<=n<=z]) for a,z in sets]
for i,(t,items) in enumerate(P):
    assert len(t)<=200,(len(t),t)
    json.dump(dict(title=t,conv_id=os.environ.get('CONV',''),items=items,**({'internal':True} if internal else {})),open(f'{out}/page{i}.json','w'),ensure_ascii=False)
    print(i,len(items),t[:60])
# One more page: is Tamil in English letters spelled the way a Chennai speaker hears it? One line or two per rule of english-letters.md.
import roman as rm
L=[(99,'The end of "work": vayle, vaylai or vayla? We write e, because we think that is what is heard. Your answer changes this ending in every sentence.',True),
 (1,'zh in thamizh, and b in virumburayn.'),(74,'Soft dh in udhavi; ndr in nandri.'),(16,'tth in mattha and b in virumburaar: is anything harder or softer than you say it?'),
 (17,'nj in therinjukka; badhil, with b.'),(24,'ny in nyaabagam. Do you hear nyaabagam or njaabagam?'),(33,'v held in evvalavu; ng in katthukkireenga.'),
 (197,'ai in paiyan, and English words kept in English spelling with the Tamil ending after a hyphen: teacher-aa.'),(140,'cch in mannicchidunga; r in muyarchi.'),(234,'s in seyra; cch in sandhicchayn.')]
long3='இப்போ  நீங்க  பேசுறேன்'.split()
def ex(system): rm.use(system);s=' · '.join(map(rm.roman,long3));rm.use(rm.LONG);return s
li=[dict(id='q-long',source='One way to write every long vowel. '+' · '.join(long3)+'\n(now · you · I speak)',proposed=ex('letters'),options=[ex('lines')],
     note='For an English speaker who has never seen Tamil. Two letters for each long vowel (aa, ee, oo, ay, oh), or a line over each one (ā, ī, ū, ē, ō)? We chose letters. Your answer changes every sentence.'),
  dict(id='q-pod1-sarah',source='A name for a woman in a listening story. She lives and works in Chennai, and her neighbour greets her each day.\nIn English she is Sarah.',proposed='சரண்யா (Saranya)',options=['பிரியா (Priya)','கவிதா (Kavitha)'],
     note='Is this an ordinary name for a working woman in Chennai today, about 30? Accept, tap another, or write a better one.'),
  dict(id='q-pod1-anna',source='A Frenchwoman in the same story is called Anna. She says: "My name is Anna."',proposed='Keep Anna',options=['Change it: it sounds like அண்ணா (elder brother)'],
     note='Would people in Chennai hear "elder brother" and find it odd or funny? If so, she gets another French name.')]
for n,note,*alt in L:
    ta=b.render(R[n]['t'],ch);o=[]
    if alt:
        for v in ('ai','a'): rm.FINAL_AI=v;o.append(rm.roman(ta))
        rm.FINAL_AI='e'
    li.append(dict(id=f'r{n}',source=f'{en[n]}\n{ta}',proposed=rm.roman(ta),note=note,**({'options':o} if o else {})))
t='Chennai Tamil in English letters, for learners who cannot read Tamil yet. Read it aloud: does it sound right? Accept, or write your own spelling. Press Submit at the end.'
assert len(t)<=200
json.dump(dict(title=t,conv_id=os.environ.get('CONV',''),items=li,**({'internal':True} if internal else {})),open(f'{out}/page{len(P)}.json','w'),ensure_ascii=False)
print(len(P),len(li),'English letters')
