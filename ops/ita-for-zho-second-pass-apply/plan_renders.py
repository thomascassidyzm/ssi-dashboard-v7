#!/usr/bin/env python3
"""cs #201·AO — after the rows are live: the render list. argv: <live-after.json> -> items.json.
1. Every intro.rerecord LEGO (intros.json, minus held items) gets a presentation line from the course template
   (services/phases/presentation-author.cjs renderIntro): Frame B '意大利语里。「{known}」。如「{seed known}」。是：' when the
   chunk is in its seed, else Frame A '意大利语里。「{known}」。是：'. Where the plan gives a context note (K23, never naming
   the sister word) it goes after '意大利语里。', as the plan's drafts put it.
2. Every LEGO / phrase a batch wrote (not deleted) whose known/target1/target2 slot is now EMPTY gets a render of its text."""
import json, sys
from load_live import load
S, L, P = load(sys.argv[1])
items = []
for it in json.load(open('intros.json')):
    s, l = L[it['legoId']]
    k, sk, note = l['known_text'], s['known_text'], it.get('note') or ''
    txt = f'意大利语里。{note}「{k}」。如「{sk}」。是：' if k in sk else f'意大利语里。{note}「{k}」。是：'
    items.append({'item': it['item'], 'family': it['family'], 'legoId': it['legoId'], 'role': 'presentation', 'text': txt,
                  'before_audio': l['presentation_audio_id']})
seen = set()
for b in ('q3', 'q1', 'q2q4'):
    for q in json.load(open(f'batch-{b}.json')):
        if q['op'] in ('lego.update', 'lego.insert'):
            lid = q.get('lego_id') or f"S{q['row']['seed_number']:04d}L{q['row']['lego_index']:02d}"
            row = L[lid][1]; key = ('lego', lid)
        elif q['op'] in ('phrase.update', 'phrase.insert'):
            pid = (q.get('phrase_id') or q['row']['id']).split(':', 1)[1]
            row = P[pid][2]; key = ('phrase', pid)
        else: continue
        if key in seen: continue
        seen.add(key)
        for slot in ('known', 'target1', 'target2'):
            if not row.get(f'{slot}_audio_id'):
                items.append({'item': q['_item'], 'family': q['_item'].split('.')[0], key[0] + 'Id': key[1], 'role': slot,
                              'text': row['known_text' if slot == 'known' else 'target_text']})
json.dump(items, open('items.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), sum(len(i['text']) for i in items), 'chars upper bound')
for i in items: print(i.get('legoId') or i.get('phraseId'), i['role'], i['text'])
