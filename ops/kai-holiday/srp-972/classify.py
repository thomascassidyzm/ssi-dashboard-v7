import json,sys,copy
d=json.load(open(sys.argv[1]))
CL={'sam','si','je','smo','ste','su','ću','ćeš','će','ćemo','ćete','me','te','se','ga','ju','nas','vas','ih','mi','ti','mu','joj','im','li','bih','bi','bismo','biste','vam','nam'}
HOLD={'S0160L02U05':'clitic move gives "ova je reč", not "it\'s this word": needs a new subject (to je ova reč)',
'S0164L02U01':'"zanimljiva je knjiga" means "the book is interesting", not "this is an interesting book"',
'S0143L01U05':'target "je stvar jedini način" does not say "it\'s the right thing": needs rewriting, not a clitic move',
'S0147L02U02':'cue says "she was kind", target is present tense: cue/target mismatch to settle first',
'S0147L02U05':'cue says "she was kind to me", target is present tense: cue/target mismatch to settle first',
'S0182L01U02':'a yes/no question: needs "je li"/"da li je", not a plain move',
'S0159L01U04':'"potpuno je ono što…" does not mean "exactly what I\'m trying to say": needs rewriting',
'S0179L01U02':'"ćeš" is its own LEGO (S0179L01 = you will); the synthetic future (govorićeš) would drop it: LEGO re-cut first',
'S0179L01U03':'same as S0179L01U02',
'S0179L01U04':'same as S0179L01U02',
'S0270L01U01':'only fix is synthetic "zakasniću", which no longer contains its LEGO "zakasniti"'}
rows=[]
for s in d['seeds']:
  for l in s['legos']:
    for p in l['basket_phrases']:
      if p['phrase_role']!='use': continue
      w=p['target_text'].split()
      if not w or w[0].lower() not in CL: continue
      rows.append((l,p))
fix,hold,skip=[],[],[]
for l,p in rows:
  pid=p['id'].split(':')[1]; t=p['target_text']; dec=p['decomposition'] or []
  first=t.split()[0]
  if first=='mi' and (t.split()[1] in ('smo','se','nismo','želimo') ) : skip.append((pid,t,'"mi" here is the subject pronoun "we", not the clitic')); continue
  if t.startswith('ti si '): skip.append((pid,t,'"ti" is the subject pronoun "you"')); continue
  if pid in HOLD: hold.append((pid,p['known_text'],t,HOLD[pid])); continue
  if pid=='S0293L01U01':
    nd=[dict(dec[2],target='on')]+[dict(dec[0],target=' će')]+dec[1:2]+dec[3:]
    fix.append((l,p,'on će se naći sa mnom',nd,'subject-fronting')); continue
  toks=[x['target'].strip() for x in dec]
  # leading single-clitic tiles
  k=0
  while k<len(dec) and toks[k].lower() in CL: k+=1
  if k==0 or k>=len(dec):
    hold.append((pid,p['known_text'],t,'clitic is inside a multi-word LEGO tile ('+dec[0]['target'].strip()+' = '+str(dec[0].get('legoId'))+'): moving it breaks that LEGO, so the LEGO needs re-cutting first')); continue
  lead=dec[:k]; host=dec[k]
  nd=[dict(host,target=host['target'].strip())]+[dict(x,target=' '+x['target'].strip()) for x in lead]+dec[k+1:]
  for x in nd[1:1+k]:
    if x.get('legoId')=='S0177L01' or (x.get('legoId')=='S0054L01'):  # 'her'/'we' mislinks on a clitic
      x['legoId']=None; x['isGhost']=True; x['known']=''
  nt=''.join(x['target'] for x in nd)
  if nt.split()!= [w for x in [host]+lead+dec[k+1:] for w in x['target'].split()]: raise SystemExit('bad '+pid)
  # S0292 case fix
  if pid=='S0292L01U01': raise SystemExit('unexpected')
  fix.append((l,p,nt,nd,'cop' if lead[0]['target'].strip()=='je' else 'aux/pron'))
json.dump([{'pid':p['id'],'lego':l['lego_id'],'known':p['known_text'],'before':p['target_text'],'after':nt,'dec':nd,'old_dec':p['decomposition'],'t1':p['target1_audio_id'],'t2':p['target2_audio_id'],'kind':k} for l,p,nt,nd,k in fix],open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
json.dump({'hold':hold,'skip':skip},open(sys.argv[3],'w'),ensure_ascii=False,indent=1)
print(len(rows),'fix',len(fix),'hold',len(hold),'skip',len(skip))
for l,p,nt,nd,k in fix: print(p['id'][12:],'|',p['known_text'],'|',p['target_text'],'->',nt)
print('chars',2*sum(len(nt) for l,p,nt,nd,k in fix))
