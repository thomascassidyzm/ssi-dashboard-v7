#!/usr/bin/env python3
"""cs #958 — every live ita_for_eng row with Italian portare (any form) under English take/takes/took/taking/taken,
classified against Kai's ruling (2 Dec ~13:09Z, audit Q20): portare = taking something SOMEWHERE; prendere = plain taking.
Input: a Popty GET /api/production/ita_for_eng/seeds file. Output: decisions.tsv beside this file.
keep  = clearly about taking somewhere (destination, 'with me/you' = taking along, 'where'), or a person/animal being
        taken (escorting = moving them somewhere), or a component tile / the LEGO's own introduce row (the intro carries the
        'as in'); reword = plan.json; hold = Kai's call."""
import json, re, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
plan = {r['id']: r for r in json.load(open(os.path.join(HERE, 'plan.json')))}
HOLD = {
 'S0545L02B02': "seed build-up fragment of 'it's your turn to take the clean clothes upstairs'; the destination is L03, taught after L02, so it cannot be added here; delete would thin the seed's own build-up — Kai's call",
 'S0545L02B03': "same as S0545L02B02",
}
DEST = re.compile(r"\b(to (work|the doctor)|home|somewhere|outside|outdoors|upstairs|with (me|you)|where)\b", re.I)
ANIMATE = re.compile(r"\b(my mother|my dog|the children|us)\b", re.I)
d = json.load(open(sys.argv[1]))
out = []
for s in d['seeds']:
  for l in s['legos'] or []:
    rows = [('lego', l['lego_id'], l['known_text'], l['target_text'], 'lego')] + \
           [('phrase', p['id'].split(':')[1], p['known_text'], p['target_text'], p['phrase_role']) for p in l['basket_phrases'] or []]
    for kind, rid, k, t, role in rows:
      if not re.search(r"\bport(a|o|i|e|ar)\w*", t, re.I) or not re.search(r"\b(take|takes|took|taking|taken)\b", k, re.I): continue
      if rid in plan: a, why = 'reword', plan[rid]['note']; new = ' | '.join(plan[rid]['new'])
      elif rid in HOLD: a, why, new = 'hold', HOLD[rid], ''
      elif role == 'component': a, why, new = 'keep', 'component tile of a LEGO whose own text is about taking someone somewhere', ''
      elif rid in ('S0181L02', 'S0181L02B01'): a, why, new = 'keep', "the LEGO 'to take' itself; its intro now says as in 'to take this somewhere' (Kai's wording)", ''
      elif DEST.search(k): a, why, new = 'keep', 'clearly about taking somewhere: ' + DEST.search(k).group(0), ''
      elif ANIMATE.search(k): a, why, new = 'keep', 'taking a person/animal = escorting them somewhere (' + ANIMATE.search(k).group(0) + '); judgement, see report', ''
      else: a, why, new = 'hold', 'UNCLASSIFIED', ''
      out.append([s['seed_number'], kind, rid, role, k, t, a, new, why])
with open(os.path.join(HERE, 'decisions.tsv'), 'w') as f:
  f.write('seed\tkind\tid\trole\tknown\ttarget\taction\tafter\treason\n')
  for r in out: f.write('\t'.join(map(str, r)) + '\n')
print(len(out), {a: sum(1 for r in out if r[6] == a) for a in ('keep', 'reword', 'hold')})
