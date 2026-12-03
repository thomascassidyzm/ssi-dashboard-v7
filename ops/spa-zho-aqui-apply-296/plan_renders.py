#!/usr/bin/env python3
"""cs #300 — after the rows are live: the render list. argv: <live-after.json> -> items.json.
1. Every phrase a batch wrote (not deleted) whose known/target1/target2 slot is now EMPTY (the door nulls a slot whose text
   changed) gets a render of its live text; knownText = the row's live Chinese on every render (409 GENDER_PREP_NO_KNOWN otherwise).
2. The 2 LEGO fixes: their emptied known slot (朋友, 好).
3. The 2 intros, role presentation with legoId, in the #193 plan's exact wording ('The two LEGOs' section)."""
import glob, json, sys
from load_live import load
S, L, P = load(sys.argv[1])
INTROS = {'S0051L03': '西班牙语里。「朋友」。是：', 'S0122L02': '西班牙语里。「好」。如「好主意」。是：'}
items, seen = [], set()
for f in sorted(glob.glob('batches/b*.json')) + ['lego.json']:
    for q in json.load(open(f)):
        if q['op'] == 'phrase.update':
            pid = q['phrase_id'].split(':', 1)[1]; row = P[pid][2]; key = ('phraseId', pid)
        elif q['op'] == 'lego.update':
            row = L[q['lego_id']][1]; key = ('legoId', q['lego_id'])
        else: continue
        if key in seen: continue
        seen.add(key)
        for slot in ('known', 'target1', 'target2'):
            if not row.get(f'{slot}_audio_id'):
                items.append({key[0]: key[1], 'role': slot, 'cls': q.get('_cls', 'LEGO'), 'knownText': row['known_text'],
                              'text': row['known_text' if slot == 'known' else 'target_text']})
for lid, txt in INTROS.items():
    items.append({'legoId': lid, 'role': 'presentation', 'cls': 'INTRO', 'knownText': L[lid][1]['known_text'], 'text': txt,
                  'before_audio': L[lid][1]['presentation_audio_id']})
json.dump(items, open('items.json', 'w'), ensure_ascii=False, indent=1)
import collections
print(len(items), 'items;', collections.Counter(i['role'] for i in items))
print('chars upper bound: target', sum(len(i['text']) for i in items if i['role'].startswith('target')),
      'known+intro', sum(len(i['text']) for i in items if not i['role'].startswith('target')))
