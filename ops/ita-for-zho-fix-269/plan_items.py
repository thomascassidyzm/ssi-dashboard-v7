#!/usr/bin/env python3
"""cs #269 — the render items for the four #219 leftovers in ita_for_zho, from a live /seeds dump (argv[1]).
Intro text = the course's own presentation template (services/phases/presentation-author.cjs renderIntro):
Frame B '意大利语里。「{known}」。如「{seed known}」。是：' when the chunk is in its seed, else Frame A '意大利语里。「{known}」。是：'.
LEGOs whose known text #219 did not change keep their existing intro text (the clip says the right Chinese)."""
import json, sys
live = json.load(open(sys.argv[1]))
L = {l['lego_id']: (s, l) for s in live['seeds'] for l in s['legos']}
CHANGED_KNOWN = "S0001L01 S0001L03 S0011L01 S0025L03 S0033L02 S0075L01 S0086L02 S0105L02 S0114L01 S0119L01 S0128L02 S0143L02 S0146L04 S0146L03 S0147L03 S0149L03 S0153L03 S0156L01 S0160L02 S0160L01 S0182L01 S0183L01 S0183L02 S0201L01 S0260L01 S0263L01 S0295L02".split()
KNOWN_SAME = "S0099L02 S0175L01 S0176L04 S0178L01".split()   # #219 changed only their Italian
items = []
for lid in CHANGED_KNOWN:
    s, l = L[lid]
    k, sk = l['known_text'], s['known_text']
    txt = f'意大利语里。「{k}」。如「{sk}」。是：' if k in sk else f'意大利语里。「{k}」。是：'
    items.append({'part': 1, 'legoId': lid, 'role': 'presentation', 'text': txt})
for lid in KNOWN_SAME:
    old = json.load(open(sys.argv[2] + f'/pres-{lid}.json'))
    items.append({'part': 1, 'legoId': lid, 'role': 'presentation', 'text': old['text'], 'relink_old': old['audio_id']})
items += [
    {'part': 2, 'legoId': 'S0180L01', 'role': 'known', 'text': '看我的书'},
    {'part': 2, 'legoId': 'S0180L01', 'role': 'target1', 'text': 'leggere il mio libro'},
    {'part': 2, 'legoId': 'S0180L01', 'role': 'target2', 'text': 'leggere il mio libro'},
    {'part': 2, 'legoId': 'S0180L01', 'role': 'presentation', 'text': '意大利语里。「看我的书」。如「我很想看一会儿我的书。」。是：'},
    {'part': 3, 'legoId': 'S0147L03', 'role': 'known', 'text': '对我很好'},
    {'part': 4, 'legoId': 'S0114L01', 'role': 'target2', 'text': 'mi sento come se stessi',
     'approval': 'kai:2026-12-01:cs #269 brief from Kai room - S0114L01 male seat plays Elsa, record it in the male cast voice'},
]
json.dump(items, open('items.json', 'w'), ensure_ascii=False, indent=1)
print(len(items))
