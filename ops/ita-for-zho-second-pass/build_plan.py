exec(open(__import__('os').path.join(__import__('os').path.dirname(__file__),'load.py')).read())
import sys
byid={short(p):p for p in rows}
EXOVR={'S0203L01':'如果我请你帮我，你会怎么做','S0053L02':'信在包里','S0162L01':'你觉得那个怎么样','S0024L02':'我能容易地学'}
def ex_of(lid,K):
    if lid in EXOVR: return EXOVR[lid]
    for p in legos[lid]['basket_phrases']:
        if p['phrase_role']=='build' and nz(p['known_text'])!=nz(K) and K.replace('…','') and nz(K) in nz(p['known_text']): return p['known_text'].rstrip('。？')
    for p in legos[lid]['basket_phrases']:
        if p['phrase_role'] in('build','use') and nz(p['known_text'])!=nz(K): return p['known_text'].rstrip('。？')
    return K
def intro(lid,K=None,note=''):
    K=K or legos[lid]['known_text']; t=f"意大利语里。{note}「{K}」。如「{ex_of(lid,K)}」。是："
    return {'op':'intro.rerecord','lego':lid,'text':t,'text_status':'draft for the character estimate; the apply job writes the final line (O13, K23b: never name the sister word)','zh_chars':len(t),'note':note or None}
def cur(i):
    if i in legos: return {'known':legos[i]['known_text'],'target':legos[i]['target_text'],'is_new':legos[i]['is_new']}
    p=byid[i]; return {'known':p['known_text'],'target':p['target_text'],'role':p['phrase_role'],'lego':p['_lego']}
def delete(i,why): return {'op':'phrase.delete','row':i,'expect':cur(i),'why':why,'zh_chars':0,'it_chars':0}
def zh_edit(i,new,why): return {'op':'phrase.update.known','row':i,'expect':cur(i),'new_known':new,'why':why,'audio':'render Chinese; Italian clips kept','zh_chars':len(new),'it_chars':0}
def lego_target_from(lid,new_t,src,why): return {'op':'lego.update.target','lego':lid,'expect':cur(lid),'new_target':new_t,'why':why,'audio':f'link target1/target2 from {src} (same words, existing clips)','zh_chars':0,'it_chars':0}
def lego_known(lid,new_k,why,audio='render Chinese'): return {'op':'lego.update.known','lego':lid,'expect':cur(lid),'new_known':new_k,'why':why,'audio':audio,'zh_chars':0 if audio.startswith('link') else len(new_k),'it_chars':0}
def flip(lid,why): return {'op':'lego.update.is_new','lego':lid,'expect':cur(lid),'set':{'is_new':True},'why':why,'zh_chars':0,'it_chars':0,'audio':'LEGO clips exist; basket rows already voiced; needs a presentation clip (intro op)'}
def comp_del(i,why): return {'op':'component.delete','row':i,'expect':cur(i),'lego':byid[i]['_lego'],'why':why,'then':'drop the entry from lego.components; if none left (or the one left equals the whole LEGO) set type A','zh_chars':0,'it_chars':0}

F={}
# ---------------- Family 1
f1=[]
def item(fam,iid,what,choice,ops,lst): lst.append({'id':iid,'what':what,'choice':choice,'ops':ops})
item(1,'1.01','记住 = ricordare (S0006L01) and 记住 = ricorda (S0232L02). Chinese does not conjugate; the subject carries the person.','keep with context (K23): ricorda is the marked sense, prompted only with a third-person subject. All 4 cold USE rows already have one.',[intro('S0232L02',note='说别人的时候，')],f1)
item(1,'1.02','会发生(什么) = cosa succederà (S0012L02) but also sarebbe successo (S0151L02) / cosa sarebbe successo (S0201L01). Chinese has no tense; "would have happened" needs a cue.','keep with context (K23): sarebbe successo is marked, cued by 本来 (the cue #219 already uses for volevo). Two rows get the cue, two broken rows go. The two SEED sentences need the cue too: held H1.',
  [zh_edit('S0151L02U04','那本来会发生的事很有趣。','add 本来 so the prompt can only mean "would have"'),zh_edit('S0151L02U03','我知道那本来不会发生。','same'),delete('S0151L02U02','那现在不会发生 ("it won\'t happen now") cannot cue a past conditional; the Italian "non sarebbe successo adesso" is not a sentence anyone says'),delete('S0151L02B03','sarebbe successo bene is not Italian (K16)'),intro('S0151L02',note='说本来会发生的事时，'),intro('S0201L01',note='说本来会发生的事时，')],f1)
item(1,'1.03','好 = bene (S0013L02) and 好 = buono (S0135L02).','keep with context (K23): buono is marked (a thing or person is good: 那很好, 好主意, 好事). Read all 36 cold buono rows: every one carries that context; 0 row edits.',[intro('S0135L02',note='说东西好的时候，')],f1)
item(1,'1.04','回来 = tornare (S0016L02) and 回来 = indietro (S0248L02).','differentiate: the difference is real in Chinese (要回来 = get back, as in the seed 把钱要回来). Re-gloss S0248L02 to 要回来; its rows already say 想要…回来 / 要回来.',[lego_known('S0248L02','要回来','real Chinese distinction; 要 and 回来 are both in seed 248 (L26)'),intro('S0248L02',K='要回来')],f1)
item(1,'1.05','开始 = cominciare a (S0023L01) and 开始 = ho cominciato a (S0037L01).','keep with context (K23): ho cominciato a is marked (past, cued by 了). All 17 cold rows carry 了; 0 row edits.',[intro('S0037L01',note='说已经开始的时候，')],f1)
item(1,'1.06','关于 = sul (S0083L02) and 关于 = su (S0101L01).','keep with context: sul = su + il, and the word after it decides (关于说话 → sul parlare; 关于这个 → su questo). Every row prompt is deterministic; only the bare LEGO pair clashes. Intro note only.',[intro('S0083L02',note='后面接动作的时候，')],f1)
item(1,'1.07','我们 = abbiamo (S0117L03) and 我们 = noi (S0271L01).','keep with context (K23): abbiamo is marked (something we have done: 了 / 过 / 还没). One cold row has no cue and goes. (The LEGO is also glossed loosely against seed 117; a basket rebuild should re-cut it, not this pass.)',[delete('S0117L03U02','我们做得好 has no past cue, so "facciamo bene" is as right as "abbiamo fatto bene"'),intro('S0117L03',note='说我们做过的事时，')],f1)
item(1,'1.08','它 = ne (S0162L01) and 它 = lo (S0237L01).','keep with context (K23): ne is marked (觉得…怎么样, 关于…). No cold USE row prompts ne bare; intro note only. (它 is in neither seed, L26: out of scope here.)',[intro('S0162L01',note='问觉得怎么样的时候，')],f1)
item(1,'1.09','工作 = lavora (S0197L02) and 工作 = lavoro (S0273L01): verb versus noun.','keep with context, both senses specific (K23f): lavora when someone works, lavoro when it is a thing (这个工作, 很多工作). Read the 21 detector hits: all carry that context; 0 row edits.',[intro('S0197L02',note='说某人工作的时候，'),intro('S0273L01',note='说一份工作的时候，')],f1)
# rows: merge to the seed sentence
merge=[('S0009L02U04','seed 9 says un po\' l\'italiano; S0009L03U03 has the same Chinese with the seed form'),('S0009L02U01','same: S0009L03B03 has the same Chinese with the seed form'),
 ('S0063L03U05','a aiutarmi vs the seed row\'s ad aiutarmi'),('S0065L03U02','word-order twin of the seed row S0065L03U06'),
 ('S0147L03U01','twin of the seed row S0147L03U05 with different Italian'),('S0149L03U01','twin of seed row S0149L03U06'),('S0157L01U01','non posso vs the seed\'s non riuscirò, same Chinese'),
 ('S0182L02U01','twin of seed row S0182L01U06'),('S0187L01U01','finora sono molto felice vs the seed\'s sono contento finora, same Chinese'),('S0192L01U01','molto occupato vs the seed\'s occupato, same Chinese'),
 ('S0193L01U01','word-order twin of seed row S0193L01U06'),('S0199L01U01','in ufficio vs the seed\'s in un ufficio'),('S0205L01U01','che volevo dire vs the seed\'s che stavo cercando di dire, same Chinese'),
 ('S0210L02U01','di questo problema vs the seed\'s il problema'),('S0216L01U02','见了一个人 is ho incontrato at S0234L01U01; seeing vs meeting is not a real difference in Chinese 见, so merge'),
 ('S0215L01U02','今晚 = questa sera here but stasera in its own BUILD row; stasera is the taught form (S0031L02)'),('S0225L02U03','lui darebbe vs darebbe for the same Chinese in the same basket'),('S0238L02U02','tu conosci me vs conosci me in the same basket'),
 ('S0040L01B01','感觉怎么样 = come ti senti right after the LEGO teaches 感觉怎么样 = ti senti'),('S0054L01B03','drops the di più that 多学 asks for; U03 has it'),('S0091L01B02','fragment difficile pensare vs U01 è difficile pensare'),
 ('S0103L01B01','sentire bene vs U01 è bene sentire for 听很好'),('S0106L01B01','sentirci felici bene is not Italian (K16)'),('S0106L02B03','lavorare duro bene is not Italian (K16)'),
 ('S0116L01B01','la scelta migliore right after the LEGO teaches scelta migliore'),('S0182L02B01','le chiavi right after the LEGO teaches chiavi')]
for i,(r,why) in enumerate(merge):
    item(1,f'1.r{i+1:02d}',f'{r}: same Chinese as another played prompt, different Italian.','merge (delete the non-seed twin)',[delete(r,why)],f1)
diff=[('S0003L03U01','我在试着尽量多说意大利语。','the LEGO is 尽量多 = il più spesso possibile; without 尽量 the prompt is S0003L02U02\'s (spesso)'),
 ('S0022L02U05','我想快点见别人。','qualcun altro is 别人 (S0005L03); 人 alone is persone (S0022L03U04)'),('S0022L02U03','我在试着见别人。','same, against S0022L03U02'),
 ('S0033L02B01','你在学意大利语','stai imparando: 你在 carries "you are"; bare 学意大利语 is the LEGO\'s own prompt'),
 ('S0222L01U02','他在试着解释一些东西。','qualcosa is 一些东西 in this course; without it the prompt is B03\'s'),('S0227L02U01','那个男人会告诉我一些东西。','same, against B02')]
for i,(r,new,why) in enumerate(diff):
    item(1,f'1.d{i+1:02d}',f'{r}: same Chinese as another played prompt, but the Italian really says something more.','differentiate (the difference is real in Chinese)',[zh_edit(r,new,why)],f1)
lg=[('S0139L01','mi dispiace','S0139L01B01','对不起 is mi dispiace (seed 139 says Mi dispiace); every row says mi dispiace',[]),
    ('S0184L03','in ufficio','S0184L03B01','在办公室 is in ufficio; every row contains in ufficio',[]),
    ('S0203L01','cosa faresti','S0203L01B01','怎么 is the cosa; seed 203 says Cosa faresti',[delete('S0203L01U05','faresti e voglio continuare: filler, does not contain the re-cut LEGO (P25)')]),
    ('S0225L02','una risposta','S0225L02B02','一个 is the una; every row contains una risposta',[]),
    ('S0296L01','avevo bisogno','S0296L01B03','我需要 is "I needed", not "I had" (seed 296: avevo bisogno di)',[delete(x,'我过去有 = avevo ("I had") does not contain the re-cut LEGO, and avevo alone is taught nowhere (P25)') for x in ('S0296L01B02','S0296L01U01','S0296L01U02','S0296L01U05')])]
for i,(lid,t,src,why,extra) in enumerate(lg):
    note='说过去需要的时候，' if lid=='S0296L01' else ''
    item(1,f'1.l{i+1:02d}',f'{lid}: the LEGO teaches {cur(lid)["known"]} = {cur(lid)["target"]}, then its own BUILD row prompts the same Chinese for {cur(src)["target"]}.','merge: the BUILD row\'s Italian is the seed\'s; the LEGO takes it (existing clips)'+(' — and keep with context against 需要 = ho bisogno di (S0044L02): past is cued by 我说 / 过去' if lid=='S0296L01' else ''),
         [lego_target_from(lid,t,src,why)]+extra+[intro(lid,note=note)],f1)
F[1]=f1
# ---------------- Family 2
f2=[]
item(2,'2.01','S0029L03 尽快 = appena posso is not-new, but posso is first taught at seed 276. Only the seed-29 sentence uses it.','teach it: mark new (L17\'s grounds fail: it was never taught) + context note, since 尽快 = appena puoi is S0028L02',[flip('S0029L03','never taught'),intro('S0029L03',note='说自己的时候，'),intro('S0028L02',note='说对方的时候，')],f2)
item(2,'2.02','S0041L01 感觉 = mi sento is not-new; sento is first taught at 114 and 5 rows use it before then. 感觉 is already S0026L02 = sentirmi.','re-gloss to 我感觉 (in seed 41) so it does not clash, and mark new',[lego_known('S0041L01','我感觉','我感觉 is in seed 41; bare 感觉 is sentirmi'),flip('S0041L01','never taught before 114'),intro('S0041L01',K='我感觉')],f2)
item(2,'2.03','S0063L01 帮我 = aiutarmi is not-new and aiutarmi is taught nowhere; 14 played rows use it (seed 63 onwards). S0226L02 is its twin.','teach it at 63 (mark new); S0226L02 then really is a restatement and stays not-new. 帮我 = mi aiuterai (S0025L05) becomes the marked sense (你会…帮我)',[flip('S0063L01','never taught'),intro('S0063L01'),intro('S0025L05',note='问对方会不会帮的时候，')],f2)
item(2,'2.04','S0064L01 容易 = facile is not-new and facile is taught nowhere; 19 played rows use it.','teach it (mark new); 容易 = facilmente (S0024L02) is the marked sense',[flip('S0064L01','never taught'),intro('S0064L01'),intro('S0024L02',note='说怎么做的时候，')],f2)
item(2,'2.05','S0137L01 是 = essere is not-new and essere is taught nowhere; 30 played rows use it. 是 is not even in seed 137, and 是 = è everywhere (K24: basic, early).','do NOT teach 是 = essere. Grow the seed\'s new LEGO instead (L27): S0137L02 完美的 = perfetti becomes 完美 = essere perfetti. Every row in its basket already says essere perfetti; the clip exists on B01.',
     [lego_known('S0137L02','完美','完美 is the seed\'s word; 的 belonged to nothing'),lego_target_from('S0137L02','essere perfetti','S0137L02B01','L27 grow: carries essere'),intro('S0137L02',K='完美')],f2)
item(2,'2.06','S0233L02 认识 = conosce is not-new and conosce is taught nowhere; 12 played rows use it. S0290L02 is its twin.','teach it at 233 (mark new) with a context note (conosce is someone else knowing; 认识 = conosco at S0085L01 is the default). S0290L02 stays not-new.',[flip('S0233L02','never taught'),intro('S0233L02',note='说别人认识的时候，')],f2)
item(2,'2.07','S0207L02 你需要 = dovevi sits in a seed with no new LEGO, and dovevi is taught nowhere, yet seed 278\'s own sentence "Dovevi finire tutto ieri sera?" and a BUILD row use it.','add a NEW LEGO for seed 278\'s uncovered piece (L27): 你必须 = dovevi, with S0278L01B02 moved under it as BUILD. Past is cued by 昨晚.',
     [{'op':'lego.insert','lego':'S0278L02','known':'你必须','target':'dovevi','is_new':True,'type':'A','why':'L27: dovevi in seed 278 is covered by no LEGO','audio':'render Chinese + 2 Italian','zh_chars':3,'it_chars':12},
      {'op':'phrase.move','row':'S0278L01B02','to':'S0278L02','role':'build','expect':cur('S0278L01B02'),'why':'contains 你必须 = dovevi','zh_chars':0,'it_chars':0},
      {'op':'phrase.insert','lego':'S0278L02','role':'build','known':'你必须','target':'dovevi','why':'echo, on the LEGO\'s own clips','zh_chars':0,'it_chars':0},
      intro('S0278L01',K='你必须',note='说过去必须的时候，')|{'lego':'S0278L02'}],f2)
f2[-1]['ops'][-1]['text']=f2[-1]['ops'][-1]['text'].replace(ex_of('S0278L01','你必须'),'你必须昨晚完成'); f2[-1]['ops'][-1]['zh_chars']=len(f2[-1]['ops'][-1]['text'])
item(2,'2.08','#219 placed three dark seeds\' sentences under early LEGOs that break P26\'s own condition ("at whose seed every word is already taught"): seed 93 "È ora di andare adesso." under S0001L05 (seed 1; ora is taught nowhere), seed 207 under S0089L01 (dovevi taught nowhere), seed 250 under S0098L02 (risponda taught nowhere).','delete the three rows; seeds 93, 207, 250 go back on the listed-seeds list. (Seed 207\'s sentence can then sit under the new S0278L02 from 2.07: P26 "earliest later" — included.)',
     [delete('S0001L05U03','seed 93 sentence at seed 1: ora / di / andare untaught there'),delete('S0094L01U02','il solo momento è ora: ora is taught nowhere'),delete('S0098L02U04','seed 250 sentence: risponda taught nowhere'),
      delete('S0089L01U06','seed 207 sentence at seed 89: dovevi untaught there'),{'op':'phrase.insert','lego':'S0278L02','role':'use','known':seeds[207]['known_text'],'target':seeds[207]['target_text'],'audio':'seed 207\'s own three clips','why':'P26 earliest later new LEGO whose pair it contains, once 2.07 lands','zh_chars':0,'it_chars':0},
      delete('S0179L03U06','cosa farai se non riesci a finire?: riesci is taught nowhere (S0174L01 is not-new)')],f2)
F[2]=f2
# ---------------- Family 3
f3=[]
comps=[('S0005L01C01','我 = io, LEGO 我要 = vado a'),('S0008L03C01','我 = io, LEGO cosa intendo'),('S0009L01C01','我 = io, LEGO parlo'),('S0025L05C01','帮 = aiutare, LEGO mi aiuterai'),('S0052L02C01','过去 = a, LEGO voleva'),
 ('S0062L02C01','同样的 = lo stesso, LEGO allo stesso tempo'),('S0063L03C01','你 = tu, LEGO sei sicuro di'),('S0069L02C01','顾 = al, LEGO 照顾 = badare'),('S0071L01C01','我们 = noi, LEGO non volevamo'),('S0071L02C01','真 = vera, LEGO la verità'),
 ('S0072L01C01','我 = io, LEGO penso che'),('S0076L03C02','多 = molto, LEGO quanto'),('S0086L03C01','很 = molto, LEGO purtroppo'),('S0196L02C01','最新 = l\', LEGO l\'ultima (pieces swapped)'),('S0196L02C02','的 = ultima, LEGO l\'ultima (pieces swapped)'),
 ('S0211L01C01','他们 = loro, LEGO non volevano'),('S0222L01C01','他 = lui, LEGO sta cercando di'),('S0223L01C01','他 = lui, LEGO ti chiederà'),('S0224L02C01','他 = lui, LEGO ha cominciato a')]
for i,(r,w) in enumerate(comps):
    ops=[comp_del(r,'the Italian is not a piece of the LEGO (L23)')]
    if r=='S0071L02C01': ops.append(delete('S0248L01U04','una vera schifezza: vera is taught only by the deleted tile'))
    item(3,f'3.{i+1:02d}',f'{r}: tile {w}.','delete the tile (0 chars); its words are taught elsewhere before they are needed',ops,f3)
F[3]=f3
# ---------------- Family 4
f4=[]
item(4,'4.01','S0053L02 在...里 = nella: a gapped prompt (L32: "absolutely no gapped LEGOs"); its tile 里 = borsa is also wrong.','re-cut to the whole chunk 在包里 = nella borsa (S0053L03 包 = borsa is the middle piece). Both clips exist on S0053L02B03.',
   [{'op':'lego.update','lego':'S0053L02','expect':cur('S0053L02'),'set':{'known_text':'在包里','target_text':'nella borsa','type':'A','components':None},'audio':'link all three clips from S0053L02B03','zh_chars':0,'it_chars':0,'why':'L32'},delete('S0053L02B01','the 在...里 echo'),comp_del('S0053L02C01','里 = borsa (L23)'),intro('S0053L02',K='在包里')],f4)
item(4,'4.02','S0088L01 跟...人说话 = parlare con persone che: gapped Chinese; its tiles (跟 = con persone che, 人说话 = parlare) are wrong.','re-cut to 跟人说话 = parlare con persone (the whole seed chunk, 12 syllables, breaks L3). Every row contains parlare con persone.',
   [{'op':'lego.update','lego':'S0088L01','expect':cur('S0088L01'),'set':{'known_text':'跟人说话','target_text':'parlare con persone','type':'A','components':None},'audio':'render Chinese + 2 Italian','zh_chars':4,'it_chars':38,'why':'L32 + L3'},
    {'op':'phrase.update','row':'S0088L01B01','expect':cur('S0088L01B01'),'set':{'known_text':'跟人说话','target_text':'parlare con persone'},'audio':'the LEGO\'s new clips','zh_chars':0,'it_chars':0,'why':'echo'},
    comp_del('S0088L01C01','跟 = con persone che'),comp_del('S0088L01C02','人说话 = parlare'),intro('S0088L01',K='跟人说话')],f4)
item(4,'4.03','S0251L01 直到……之后 = fino a dopo: gapped (full-width …… which the 30 Nov scan did not detect).','drop the gap: 直到之后 = fino a dopo ("until afterwards"). Seed 251\'s Chinese says 以前 rather than 直到/之后 (L26): flagged, not fixed here.',
   [lego_known('S0251L01','直到之后','L32'),{'op':'phrase.update.known','row':'S0251L01B01','expect':cur('S0251L01B01'),'new_known':'直到之后','audio':'the LEGO\'s new Chinese clip','zh_chars':0,'it_chars':0,'why':'echo'},intro('S0251L01',K='直到之后')],f4)
item(4,'4.04','S0254L01 从……起 = dalla: gapped (full-width ……, missed by the scan); 起 is not in seed 254.','re-cut to 从早上 = dalla mattina (both in seed 254; mattina taught at S0175L01). Italian clips exist on S0254L01B01.',
   [lego_known('S0254L01','从早上','L32 + L26'),lego_target_from('S0254L01','dalla mattina','S0254L01B01','whole chunk'),intro('S0254L01',K='从早上')],f4)
F[4]=f4
# ---------------- Family 5
F[5]=[{'id':'5.01','what':'Seed 174 你能了解我说的吗？ / Capisci quello che sto dicendo? and seed 265 一个朋友。 / Un amico. have no new LEGO, and no new LEGO anywhere has a pair both sentences contain, so P26 gives them no home.','choice':'leave both listed (P26). Every Italian word in them is taught and drilled elsewhere (capisci at 58, quello 57, dicendo 132; un 9, amico 52 / 84), so the learner loses nothing. The only way to play them is to mark S0174L01 / S0265L01 new, which P25 forbids. S0174L01\'s gloss (你能 = riesci, not in seed 174) is wrong but never played; its one played echo elsewhere is deleted in 2.08.','ops':[]}]
held=[{'id':'H1','what':'Seeds whose Chinese is present tense but whose Italian is past: 31 你今天晚上想和我说话 = Volevi parlare con me stasera (S0031L01 想 = volevi is never taught, and 你想 = vuoi is S0020L01); 151 那不是我希望会发生的事情 = …speravo sarebbe successo; 201 我们想知道会发生什么 = Volevamo sapere cosa sarebbe successo.','recommend':'add the past cue the course already uses: 31 → 你今天晚上本来想和我说话 (then S0031L01 becomes 本来想 = volevi, marked new); 151 → 那不是我当时希望会发生的事情; 201 → 我们当时想知道会发生什么. Seed edits are your call (S15 / L25 rung 2).','zh_chars':len('你今天晚上本来想和我说话。')+len('那不是我当时希望会发生的事情。')+len('我们当时想知道会发生什么。')+len('本来想')+len(intro('S0031L01',K='本来想')['text'])},
      {'id':'H2','what':'Two Italian synonyms under one Chinese word, with no context that separates them: 高兴 = contento (S0076L01) and felice (S0129L01); 花时间 = prendersi del tempo (S0065L02) and trascorrere (S0209L03, not-new, never taught).','recommend':'高兴: change seed 129\'s Chinese 我很高兴 → 我很开心 (开心 already prompts felice in the course) and re-gloss S0129L01 to 开心 — a seed edit. 花时间: leave S0209L03 not-new and untaught; only seed 209\'s own sentence uses trascorrere.','zh_chars':len('我很开心你做得这么好。')+2+30},
      {'id':'H3','what':'Seed 286 喜欢说意大利语的人。 = Persone a cui piace parlare italiano. S0286L02 对...来说喜欢的 = a cui is gapped, and its sister LEGOs are 喜欢 = persone and 喜欢 = piace. A Chinese relative clause (喜欢…的人) has no gap-free chunk that fits 8 syllables.','recommend':'re-cut with a seed change you choose, or leave seed 286 as is until its basket is rebuilt. 4 gapped BUILD rows (S0286L02B01–B04) stay until then.','zh_chars':0}]
plan={'course':'ita_for_zho','job':'cs #954','status':'PLAN ONLY — nothing applied, 0 characters spent','live_read':'GET :3470/api/production/ita_for_zho/seeds at 2026-12-02T13:14:03Z (668 seeds, 300 with LEGOs, 644 LEGOs, 4,415 rows)','families':F,'held_for_kai':held,
      'apply_notes':['Re-read the course live before applying; other Italian jobs ran on 2 Dec. Every op carries expect = the text read at 13:14Z: refuse on mismatch.','O13: every LEGO text change re-records its presentation clip in the same pass (intro ops listed).','Character figures: Chinese once (Cartesia f9a4b3a6 by the resolver), Italian twice (two target voices). Upper bounds: library-first may make some free.']}
for k,v in F.items():
    zh=sum(o.get('zh_chars',0) for it in v for o in it['ops']); itc=sum(o.get('it_chars',0) for it in v for o in it['ops'])
    plan.setdefault('totals',{})[f'family{k}']={'items':len(v),'ops':sum(len(it['ops']) for it in v),'zh_chars':zh,'it_chars':itc,'total':zh+itc,
       'deletes':sum(1 for it in v for o in it['ops'] if o['op'] in('phrase.delete','component.delete'))}
plan['totals']['grand']={k:sum(t[k] for n,t in plan['totals'].items() if n!='grand') for k in ('items','ops','zh_chars','it_chars','total','deletes')}
json.dump(plan,open(sys.argv[1],'w'),ensure_ascii=False,indent=1)
print(json.dumps(plan['totals'],indent=1)); print([ (h['id'],h['zh_chars']) for h in held])
