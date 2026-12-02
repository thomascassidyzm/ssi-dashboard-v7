import json,sys,datetime
d=json.load(open('course.json')); S={s['seed_number']:s for s in json.load(open('seeds.json'))['seeds']}
P={p['id'].split(':')[1]:p for p in d['phrases']}
R={}
for f in ['renders-apply.jsonl']:
  try:
    for x in map(json.loads,open(f)):
      if x['r'].get('audioId'): R[(x['role'],x['text'])]=x['r']['audioId']
  except FileNotFoundError: pass
def a(role,text): return R.get((role,text),'MISSING:'+role+':'+text)
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
C='ita_for_eng'
def pu(pid,known=None,target=None,k_aid=None,t1=None,t2=None,allow=False):
  p=P[pid]; s={}; e={'target_text':p['target_text'],'known_text':p['known_text']}
  if known is not None: s['known_text']=known
  if target is not None: s['target_text']=target
  o=[{'op':'phrase.update','phrase_id':C+':'+pid,'expect':e,'set':s}]
  for slot,aid in [('known',k_aid),('target1',t1),('target2',t2)]:
    if aid: 
      x={'op':'audio.link','target':'phrase','phrase_id':C+':'+pid,'slot':slot,'audio_id':aid}
      if allow and slot=='target1': x['allow_text_mismatch']=True
      o.append(x)
  return o
def pdel(pid): p=P[pid]; return [{'op':'phrase.delete','phrase_id':C+':'+pid,'expect':{'target_text':p['target_text'],'known_text':p['known_text']}}]
def tt(t,allow=False,**kw): return dict(t1=a('target1',t),t2=a('target2',t),allow=allow,**kw)
B={}
# ---- 407
L=[x for x in S[407]['legos'] if x['lego_id']=='S0407L01'][0]
ops=[{'op':'lego.update','lego_id':'S0407L01','expect':{'target_text':L['target_text']},'set':{'target_text':'dare il buon esempio','components':[{'known':'to give','target':'dare'},{'known':'a good example','target':'il buon esempio'}],'target1_audio_id':a('target1','dare il buon esempio'),'target2_audio_id':a('target2','dare il buon esempio')}}]
ops+=pu('S0407L01C02',known='a good example',target='il buon esempio',k_aid=a('known','a good example'),**tt('il buon esempio'))
ops+=pdel('S0407L01C03')
for pid in ['S0407L01B01','S0407L01B02','S0407L01B03','S0407L01U01','S0407L01U02','S0407L01U03','S0407L01U04','S0407L01U05']:
  t=P[pid]['target_text'].replace('un buon esempio','il buon esempio'); ops+=pu(pid,target=t,**tt(t))
s=S[407]; ops+=pu('S0407L02U01',target=s['target_text'],t1=s['target1_audio_id'],t2=s['target2_audio_id'])
B['407']=ops
# ---- 424
s=S[424]; t='no, stanno sprecando il tempo di tutti'
ops=[{'op':'seed.update','seed_number':424,'expect':{'target_text':s['target_text']},'set':{'target_text':t,'target1_audio_id':a('target1',t),'target2_audio_id':a('target2',t)}},{'op':'seed.update','seed_number':424,'set':{'approved_at':now}}]
ops.append({'op':'phrase.insert','row':{'id':C+':S0424L02U05','course_code':C,'seed_number':424,'lego_index':2,'position':10,'known_text':s['known_text'],'target_text':t,'phrase_role':'use','status':'draft','introduce':True,'metadata':{'format':'build_use','authored':'cs #926 P26 seed sentence (Kai Q8 2 Dec)'},'connected_lego_ids':[],'lego_position':'end','word_count':len(t),'lego_count':2,'known_audio_id':s['known_audio_id'],'target1_audio_id':a('target1',t),'target2_audio_id':a('target2',t)}})
B['424']=ops
# ---- new LEGOs
def newlego(n,known,target,rows,why):
  s=S[n]; li=max(l['lego_index'] for l in s['legos'])+1; lid='S%04dL%02d'%(n,li)
  pres="The Italian for: '%s', is: <break time=\"300ms\"/> <break time=\"10ms\"/>"%known
  ops=[{'op':'lego.insert','row':{'seed_number':n,'lego_index':li,'known_text':known,'target_text':target,'type':'A','is_new':True,'status':'draft','known_audio_id':a('known',known),'target1_audio_id':a('target1',target),'target2_audio_id':a('target2',target),'presentation_audio_id':a('presentation',pres)}}]
  pos=0
  allr=[(known,target,'build','B')]+rows
  nb=nu=0
  for i,(k,t,role,_) in enumerate(allr):
    pos+=1
    if role=='build': nb+=1; pid='%sB%02d'%(lid,nb)
    else: nu+=1; pid='%sU%02d'%(lid,nu)
    meta={'buildup':'lego'} if i==0 else {'format':'build_use','authored':why}
    lp='middle' if i==0 else ('end' if t.endswith(target) else 'start' if t.startswith(target) else 'middle')
    row={'id':C+':'+pid,'course_code':C,'seed_number':n,'lego_index':li,'position':pos,'known_text':k,'target_text':t,'phrase_role':role,'status':'draft','introduce':True,'metadata':meta,'connected_lego_ids':[],'lego_position':lp,'word_count':len(t),'lego_count':1 if i==0 else max(2,len(t.split())//2)}
    if role=='seed':
      row['phrase_role']='use'; row.update(known_audio_id=s['known_audio_id'],target1_audio_id=s['target1_audio_id'],target2_audio_id=s['target2_audio_id'])
    else: row.update(known_audio_id=a('known',k),target1_audio_id=a('target1',t),target2_audio_id=a('target2',t))
    ops.append({'op':'phrase.insert','row':row})
  ops.append({'op':'audio.update','audio_id':a('presentation',pres),'set':{'lego_id':lid}})
  return ops
s188=S[188]; s296=S[296]
B['188']=newlego(188,'to change','cambiare',[("I want to change","voglio cambiare",'build',0),("I don't need to change","non ho bisogno di cambiare",'build',0),("I want to change something","voglio cambiare qualcosa",'use',0),("I can change that","posso cambiare quello",'use',0),("I don't want to change anything","non voglio cambiare niente",'use',0),(s188['known_text'],s188['target_text'],'seed',0)],'cs #926 Kai Q8 2 Dec: new LEGO to change')
B['296']=newlego(296,'I needed','avevo bisogno di',[("I needed more time","avevo bisogno di più tempo",'build',0),("I needed money","avevo bisogno di soldi",'use',0),("I needed something","avevo bisogno di qualcosa",'use',0),("I needed time","avevo bisogno di tempo",'use',0),(s296['known_text'],s296['target_text'],'seed',0)],'cs #926 Kai Q8 2 Dec: new LEGO I needed')
# ---- Q9
ops=[]
for pid,t in [('S0202L01U08','penso che nessuno fosse sicuro di cosa fare'),('S0203L01U08','penso che nessuno sia sicuro di cosa faresti'),('S0572L02U02','non sono sicuro di cosa è successo'),('S0260L01U07','non ho la minima idea di cosa fare'),('S0047L01U02','penso che tu parli italiano molto bene'),('S0149L01U09','ti ho detto questo, quindi spero che tu ci pensi'),('S0281L05U04','cominci prima di me'),('S0281L05U08','cominci prima del tuo amico')]:
  ops+=pu(pid,target=t,**tt(t,allow=True))
ops+=pdel('S0198L02B04')+pdel('S0281L05B01')
L=[x for x in S[464]['legos'] if x['lego_id']=='S0464L03'][0]; c2=P['S0464L03C02']
ops.append({'op':'lego.update','lego_id':'S0464L03','expect':{'target_text':L['target_text']},'set':{'target_text':'lo ha dimenticato','type':'A','components':None,'target1_audio_id':c2['target1_audio_id'],'target2_audio_id':c2['target2_audio_id']}})
ops+=pdel('S0464L03C01')+pdel('S0464L03C02')
ops+=pu('S0464L03B01',target='lo ha dimenticato',t1=c2['target1_audio_id'],t2=c2['target2_audio_id'])
for pid in ['S0464L03B02','S0464L03B03','S0464L03U01','S0464L03U02','S0464L03U03','S0464L03U04','S0464L03U05','S0468L03U01','S0472L03U04']:
  t=P[pid]['target_text'].replace('lei lo ha dimenticato','lo ha dimenticato'); ops+=pu(pid,target=t,**tt(t,allow=True))
B['q9']=ops
KG={'407':"Kai 2 Dec ~12:35Z audit d/db923b9c Q7: seed 407 keeps dare il buon esempio, LEGO re-cut: Y",'424':"Kai 2 Dec 12:36Z audit d/db923b9c Q8: 'Seeds 424, 188 and 296 as recommended? Y'",'188':"Kai 2 Dec 12:36Z audit d/db923b9c Q8: 'Seeds 424, 188 and 296 as recommended? Y'",'296':"Kai 2 Dec 12:36Z audit d/db923b9c Q8: 'Seeds 424, 188 and 296 as recommended? Y'",'q9':"Kai 2 Dec 12:37Z audit d/db923b9c Q9: 'The other four consistency calls, as recommended? Y'"}
for k,ops in B.items():
  json.dump({'ops':ops,'kai_go':KG[k],'reason':'cs #926: '+KG[k]},open('b-%s.json'%k,'w'),ensure_ascii=False,indent=1)
  miss=sum(json.dumps(o).count('MISSING') for o in ops); print(k,len(ops),'ops, missing clips:',miss)
