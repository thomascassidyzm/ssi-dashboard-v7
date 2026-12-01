#!/usr/bin/env python3
"""cs #223: listening-page spec for clip-page.cjs — every clip the happy rule put on a row (render-live.json, the two
existing 'plus heureux' clips linked to S0485L01, the S0656 female re-record). usage: python3 -I listen_spec.py <out_dir> <spec.json>"""
import json, os, sys, urllib.request
H = os.path.dirname(os.path.abspath(__file__)); out_dir, spec = sys.argv[1], sys.argv[2]; os.makedirs(out_dir, exist_ok=True)
R = json.load(open(f'{H}/render-live.json'))
items = [(r['id'], r['role'], r['text'], r['audioId'], r['source']) for r in R if r['audioId']]
items += [('S0485L01 + B01', 'target1', 'plus heureux', 'd2285d8a-6d6f-4637-a8ff-9c3545fc61f0', 'existing'),
          ('S0485L01 + B01', 'target2', 'plus heureux', 'c4bbb2bf-5664-48d9-8703-2e3816aff098', 'existing'),
          ('S0656L01U16', 'target1 female', "j'aurais été contente de parler avec vous tous", 'fb8ba05d-8e8b-4472-8b17-b4e6fb65fe7f', 're-recorded rev 2')]
order = {'presentation': 0, 'known': 1, 'target1': 2, 'target1 female': 2, 'target2': 3}
items.sort(key=lambda x: (x[0][:8], order.get(x[1], 9)))
seen, clips = set(), []
for rid, role, text, a, src in items:
    if (rid, role) in seen: continue
    seen.add((rid, role)); dest = os.path.join(out_dir, f"{a}.mp3")
    if not os.path.exists(dest):
        q = urllib.request.Request(f"http://localhost:3470/api/production/fra_for_eng/audio/{a}/url", headers={'x-agent-id': 'kai-223'})
        urllib.request.urlretrieve(json.load(urllib.request.urlopen(q, timeout=60))['url'], dest)
    t = text.split(' <break')[0]
    clips.append({'label': f"{rid} · {role} · {t} · {src} · {a[:8]}", 'file': os.path.abspath(dest)})
json.dump({'title': 'fra_for_eng happy rule (#223, 1 Dec): new cues, intros and French clips, UNHEARD',
           'intro': "Kai's rule: happy with/to/that/about = content, joyful happy = heureux. Every clip the change put on a row: the re-glossed LEGO intros (two now say 'meaning joyful'), the recut English cues, the new French for seed 448 ('…contents d'aider'), seed 485 ('plus heureux') and the two 'happy about this' rows, and seed 656's new female form. UNHEARD: Kai's ear is the check.",
           'review': True, 'clips': clips}, open(spec, 'w'), ensure_ascii=False, indent=1)
print(len(clips), 'clips')
