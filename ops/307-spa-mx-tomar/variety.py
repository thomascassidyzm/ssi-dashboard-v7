#!/usr/bin/env python3
# cs #307·AO round 2 — Kai 3 Dec 10:20Z: "prefer adding back variety instead of deleting". Every row deleted by event 4b9cabfd
# comes back in its own id and position as a NEW, different sentence that keeps its LEGO and uses only taught words (taught.py).
# argv: <pre-apply GET /seeds dump> <current GET /seeds dump>. Writes variety-plan.json + variety-batch.json (phrase.insert only).
import json, sys, os, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
NEW = {
 'S0094L03B02': ("she's going to speak", 'ella va a hablar'),
 'S0094L03B03': ("she's going to learn", 'ella va a aprender'),
 'S0094L03B04': ("it's going to happen today", 'va a pasar hoy'),
 'S0094L03B06': ("it's not going to happen today", 'no va a pasar hoy'),
 'S0094L03B08': ("I think it's not going to happen", 'creo que no va a pasar'),
 'S0094L03U01': ("I think she's going to speak Spanish very well", 'creo que ella va a hablar español muy bien'),
 'S0094L03U02': ("she's going to keep on learning Spanish", 'ella va a seguir aprendiendo español'),
 'S0094L03U03': ("it's going to happen, but I don't know when", 'va a pasar, pero no sé cuándo'),
 'S0095L03U01': ('I can go by bus', 'puedo ir en el camión'),
 'S0095L03U02': ('I want to go by bus', 'quiero ir en el camión'),
 'S0095L03U07': ('do you want to go home by bus?', '¿quieres ir a casa en el camión?'),
 'S0095L03U12': ("I don't want to go by bus tonight", 'no quiero ir en el camión esta noche'),
 'S0095L03U14': ("she's going to go home by bus", 'ella va a ir a casa en el camión'),
 'S0095L04U01': ('I can go home on the next bus', 'puedo ir a casa en el próximo camión'),
 'S0095L04U03': ('I want to go on the next bus', 'quiero ir en el próximo camión'),
 'S0095L04U05': ('do you want to go on the next bus?', '¿quieres ir en el próximo camión?'),
 'S0095L04U07': ('I need to go home on the next bus now', 'necesito ir a casa en el próximo camión ahora'),
 'S0095L04U09': ("I'm going to go on the next bus", 'voy a ir en el próximo camión'),
 'S0095L04U10': ("I don't want to go on the next bus tonight", 'no quiero ir en el próximo camión esta noche'),
 'S0095L04U11': ('I need to go on the next bus', 'necesito ir en el próximo camión'),
 'S0095L04U12': ("I think I'm going to go on the next bus", 'creo que voy a ir en el próximo camión'),
 'S0095L04U14': ('I would like to go home on the next bus', 'me gustaría ir a casa en el próximo camión'),
 'S0095L04U15': ("she's going to go home on the next bus", 'ella va a ir a casa en el próximo camión'),
 'S0116L01U01': ("it's a difficult decision", 'es una decisión difícil'),
 'S0116L01U04': ("I don't know if it's the best decision", 'no sé si es la mejor decisión'),
 'S0116L01U07': ("I think it's the only decision", 'creo que es la única decisión'),
 'S0116L01U09': ('I want to talk about the decision with you', 'quiero hablar de la decisión contigo'),
}
C = 'spa_mx_for_eng'
before = json.load(open(sys.argv[1]))['seeds']; now = json.load(open(sys.argv[2]))['seeds']
os.environ['SEEDS'] = sys.argv[2]; import taught
old = {p['id']: (p, l) for s in before for l in s['legos'] for p in l['basket_phrases']}
live = {p['id'] for s in now for l in s['legos'] for p in l['basket_phrases']}
basket = {}
for s in now:
  for l in s['legos']: basket[l['lego_id']] = {p['target_text'].strip('¿?').lower() for p in l['basket_phrases']}
ops, plan, held = [], [], []
for short, (kn, tt) in NEW.items():
  pid = f'{C}:{short}'; p, l = old[pid]; lid = short[:8]
  bad = taught.check(p['seed_number'], l['lego_index'], tt)
  why = 'id live again' if pid in live else (f'untaught {bad}' if bad else ('duplicate in basket' if tt.strip('¿?').lower() in basket[lid] else None))
  if not re.search(re.escape(l['target_text']), tt): why = why or 'LEGO not contained'
  if why: held.append({'id': pid, 'why': why}); continue
  basket[lid].add(tt.strip('¿?').lower())
  row = {k: p[k] for k in ('seed_number', 'lego_index', 'phrase_role', 'position', 'metadata', 'lego_position', 'introduce', 'status')}
  row.update(id=pid, lego_id=p['lego_id'], known_text=kn, target_text=tt, word_count=len(tt), lego_count=max(1, len(re.findall(r'\w+', tt)) // 2))
  ops.append({'op': 'phrase.insert', 'row': row})
  plan.append({'id': pid, 'role': p['phrase_role'], 'action': 'reinsert (was deleted)', 'before': {'known_text': p['known_text'], 'target_text': p['target_text']}, 'after': {'known_text': kn, 'target_text': tt}})
json.dump({'rows': plan, 'held': held}, open('variety-plan.json', 'w'), ensure_ascii=False, indent=1)
json.dump({'ops': ops}, open('variety-batch.json', 'w'), ensure_ascii=False, indent=1)
print(len(ops), 'inserts; held', held)
