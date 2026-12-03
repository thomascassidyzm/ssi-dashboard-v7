#!/usr/bin/env python3
# cs #307·AO — card 4 (#301·AO d/4555de7f): spa_mx_for_eng tomar. argv: <GET /api/production/spa_mx_for_eng/seeds dump>
# Writes plan.json (every decision, before -> after) and batch.json (Popty edit ops, each guarded by `expect` = live text).
# Decisions (canon): L27 grow S0116L02 -> "I could make | podría tomar"; P17/O12 every row under it must hold the whole LEGO;
# K15 the 29 rows of seeds 94-95 go downward (delete where the basket keeps its floor of 3 BUILD + 5 USE, else reword with taught
# words only - vetted by taught.py); S0116L01 (decisión, taught BEFORE L02 in the same seed) also used tomar = P2 forward reference.
import json, sys
C = 'spa_mx_for_eng'
D = {  # (lego, target before) -> ('delete'|(known_after, target_after))
 # seed 94 'va a' (S0094L03): keep B9, B11 + 1 reword as BUILD; U15, U17 + 3 rewords as USE
 ('S0094L03','va a tomar un rato'):'delete', ('S0094L03','va a tomar tiempo'):'delete', ('S0094L03','no va a tomar mucho'):'delete',
 ('S0094L03','creo que va a tomar más'):("I think it's going to happen",'creo que va a pasar'),
 ('S0094L03','va a tomar más tiempo'):'delete', ('S0094L03','creo que va a tomar un rato'):'delete',
 ('S0094L03','creo que va a tomar un rato más'):'delete', ('S0094L03','va a tomar más tiempo, pero lo estoy intentando'):'delete',
 ('S0094L03','no va a tomar mucho, creo'):'delete',
 ('S0094L03','va a tomar tiempo aprender bien'):("she's going to learn well",'ella va a aprender bien'),
 ('S0094L03','creo que va a tomar un rato para entender'):("I think she's going to understand",'creo que ella va a entender'),
 ('S0094L03','va a tomar más tiempo, desafortunadamente'):("it's not going to happen, unfortunately",'no va a pasar, desafortunadamente'),
 # seed 95 'camión' (S0095L03): 7 USE stay without tomar -> delete all 5 tomar USE; BUILD B3 reworded (B is at 3 incl. bare)
 ('S0095L03','tomar el camión'):('go by bus','ir en el camión'),
 ('S0095L03','puedo tomar el camión'):'delete', ('S0095L03','quiero tomar el camión'):'delete',
 ('S0095L03','necesito tomar el camión ahora'):'delete', ('S0095L03','no quiero tomar el camión esta noche'):'delete',
 ('S0095L03','necesito tomar el camión para ir a casa'):'delete',
 # seed 95 'el próximo camión' (S0095L04): 5 USE stay without tomar -> delete all 10 tomar USE; BUILD B5 reworded
 ('S0095L04','tomar el próximo camión'):('go on the next bus','ir en el próximo camión'),
 **{('S0095L04',t):'delete' for t in ['puedo tomar el próximo camión','quiero tomar el próximo camión','¿quieres tomar el próximo camión?',
   'necesito tomar el próximo camión ahora','voy a tomar el próximo camión para ir a casa','no quiero tomar el próximo camión esta noche',
   'quiero tomar el próximo camión para ir a casa','¿puedo tomar el próximo camión para ir a casa?',
   'me gustaría tomar el próximo camión para ir a casa','ella quiere tomar el próximo camión para ir a casa esta noche']},
 # seed 116 L01 'decisión' (taught before L02 podría tomar): 8 tomar USE -> 4 deleted, 4 reworded (U5 + 4 = floor 5)
 ('S0116L01','tomar una decisión'):'delete', ('S0116L01','la decisión que tenemos que tomar'):'delete',
 ('S0116L01','tenemos que tomar una decisión antes de que tenga que irme'):'delete',
 ('S0116L01','por eso es difícil tomar una decisión cuando no estás listo'):'delete',
 ('S0116L01','la decisión que quiero tomar'):('I think this is the best decision','creo que esta es la mejor decisión'),
 ('S0116L01','él sabía que tomar una decisión así es difícil'):('he knew that a decision like that is difficult','él sabía que una decisión así es difícil'),
 ('S0116L01','quiero pensar en la decisión que tenemos que tomar'):('I want to think about the decision','quiero pensar en la decisión'),
 ('S0116L01','creo que esta no es la mejor decisión que puedo tomar ahora'):("it's a very important decision",'es una decisión muy importante'),
 # seed 116 L02 grown to 'podría tomar' (P17/O12: every row holds the whole LEGO)
 ('S0116L02','podría tomar'):('I could make a decision','podría tomar una decisión'),  # first: the basket's target texts are unique, so B02 must leave 'podría tomar' before B01 takes it
 ('S0116L02','podría'):('I could make','podría tomar'),
 ('S0116L02','podría hablar'):('the decision I could make','la decisión que podría tomar'),
 ('S0116L02','podría aprender'):("I think it's the only decision I could make",'creo que es la única decisión que podría tomar'),
 ('S0116L02','no podría recordar'):("I couldn't make a decision",'no podría tomar una decisión'),
 ('S0116L02','solo quiero saber si podría hacer algo diferente'):('I just want to know if I could make a decision now','solo quiero saber si podría tomar una decisión ahora'),
 ('S0116L02','él sabía que podría tener una conversación en español'):('he knew I could make a decision like that','él sabía que podría tomar una decisión así'),
}
NEW = [  # inserted rows
 {'id': f'{C}:S0116L02B04','seed_number':116,'lego_index':2,'phrase_role':'build','position':4,'known_text':'I could make the decision','target_text':'podría tomar la decisión'},
]
LEGO = {'lego_id':'S0116L02','expect':{'known_text':'could','target_text':'podría'},
        'set':{'known_text':'I could make','target_text':'podría tomar','type':'M',
               'components':[{'known':'could','target':'podría'},{'known':'make','target':'tomar'}]}}
seeds = json.load(open(sys.argv[1]))['seeds']
rows = {}
for s in seeds:
  for l in s['legos']:
    for p in l['basket_phrases']: rows.setdefault((l['lego_id'], p['target_text']), []).append((p, l))
plan, ops, held = [], [], []
lv = [l for s in seeds for l in s['legos'] if l['lego_id']=='S0116L02'][0]
if all(lv[k]==v for k,v in LEGO['expect'].items()): ops.append({'op':'lego.update','lego_id':'S0116L02','set':LEGO['set'],'expect':LEGO['expect']})
else: held.append({'lego':'S0116L02','why':'drift','live':[lv['known_text'],lv['target_text']]})
for (lego, tt), act in D.items():
  m = rows.get((lego, tt), [])
  if len(m) != 1: held.append({'lego':lego,'target':tt,'why':f'{len(m)} live matches'}); continue
  p, _ = m[0]
  e = {'known_text':p['known_text'],'target_text':p['target_text']}
  if act == 'delete':
    ops.append({'op':'phrase.delete','phrase_id':p['id'],'expect':e})
    plan.append({'id':p['id'],'role':p['phrase_role'],'action':'delete','before':e})
  else:
    ops.append({'op':'phrase.update','phrase_id':p['id'],'set':{'known_text':act[0],'target_text':act[1]},'expect':e})
    plan.append({'id':p['id'],'role':p['phrase_role'],'action':'reword','before':e,'after':{'known_text':act[0],'target_text':act[1]}})
for n in NEW:
  if (('S0116L02', n['target_text']) in rows): held.append({'id':n['id'],'why':'target already in basket'}); continue
  row = dict(n, lego_id='S0116L02', status='draft', introduce=True, metadata={'format':'build_use'}, lego_position='start',
             word_count=len(n['target_text']), lego_count=2)  # this course stores word_count as the target's character count (decisión=8)
  ops.append({'op':'phrase.insert','row':row})
  plan.append({'id':n['id'],'role':n['phrase_role'],'action':'insert','after':{'known_text':n['known_text'],'target_text':n['target_text']}})
# B04 sits at position 4 (after the three BUILD rows); every USE row of S0116L02 moves down one place (position only).
for p in lv['basket_phrases']:  # every row, by id (two rows share one target text)
  if p['phrase_role'] == 'use' and p['position'] >= 4:
    ops.append({'op':'phrase.update','phrase_id':p['id'],'set':{'position':p['position']+1},'expect':{'position':p['position']}})
json.dump({'lego':LEGO,'rows':plan,'held':held}, open('plan.json','w'), ensure_ascii=False, indent=1)
# order: LEGO grow; USE position shifts highest first (no transient clash if positions are unique); text edits/deletes; insert last
pos = sorted([o for o in ops if o['op']=='phrase.update' and set(o['set'])=={'position'}], key=lambda o: -o['set']['position'])
rest = [o for o in ops if o not in pos and o['op']!='phrase.insert' and o['op']!='lego.update']
ops = [o for o in ops if o['op']=='lego.update'] + pos + rest + [o for o in ops if o['op']=='phrase.insert']
json.dump({'ops':ops}, open('batch.json','w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(ops),'ops', Counter(x['action'] for x in plan), 'held', held)
