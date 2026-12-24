"""Adds the clips the 22 December list left out to tools/audio/resemble/order.json (cs #864).
missed.py <playmiss.json> <script-view.json>...  Phrases of LEGOs already in the live round order, by round then position."""
import json, gzip, os, sys
from collections import Counter
H = os.path.dirname(os.path.abspath(__file__)) + '/../'; ORDER = H + '../../tools/audio/resemble/order.json'
C = 'cym_sv2_for_eng'
B = [('White',1),('Yellow',14),('Orange',34),('Green',69),('Blue',129),('Purple',237),('Brown',533),('Black',732)]
HOLD = ('7db117ae','fcd489da','8308773e','76d4ede6','91166288')
use = json.load(gzip.open(H + 'inuse.json.gz'))[C]; rnd = {}
for f in sys.argv[2:]:
    for (c, _), w in json.load(open(f)):
        if c != C: continue
        for l in (l for s in w.get('seeds', []) for l in s['legos']):
            r = [use[p[k]][0] for p in l['phrases'] if p['type'] == 'lego_debut' for k in ('target1_audio_uuid', 'target2_audio_uuid') if p.get(k) in use]
            if r: rnd[l['lego_id']] = min(r)
order = json.load(open(ORDER)); known = {o['id'] for o in order['items']}; out = []; left = Counter()
for i, (course, kind, seed, pos, new, voice, day, text, row) in json.load(open(sys.argv[1])).items():
    r = rnd.get(row.split(':')[-1][:8])
    if i in known or i.startswith(HOLD) or r is None or voice not in ('human_dan_cym_s', 'human_eleri_cym_s'): left['known/hold/no round'] += 1; continue
    out.append(((r, pos, voice), {'id': i, 'course': course, 'voice': voice, 'belt': [n for n, a in B if r >= a][-1], 'kind': 'course'}))
out.sort(key=lambda x: x[0]); items = order.pop('items') + [o for _, o in out]
order['added'] = '2026-12-24'
head = json.dumps(order, separators=(',', ':'))[:-1]
open(ORDER, 'w').write(head + ',"items":[\n' + ',\n'.join(json.dumps(o, separators=(',', ':')) for o in items) + '\n]}\n')
print('added', len(out), 'left out', dict(left), 'total', len(items), Counter(o['belt'] for _, o in out), Counter(o['voice'] for _, o in out))
