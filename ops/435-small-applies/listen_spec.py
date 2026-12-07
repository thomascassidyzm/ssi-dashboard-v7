#!/usr/bin/env python3
# cs #435: ONE listen-page spec (clip-page.cjs) for every clip this job linked, numbered by item:
#   1 = ara_lb 46 slots (ara/batches/01-links.json), 2 = deu 7 slots (deu/results), 3 = kor S0634L03 known + intro.
# Read-only: clip urls from Popty's audio url route; no DB code, no renders.   python3 listen_spec.py <clip dir> <spec out>
import json, os, sys, urllib.request
D = os.path.dirname(os.path.abspath(__file__)); out_dir, spec = sys.argv[1], sys.argv[2]; os.makedirs(out_dir, exist_ok=True)
A = D + '/../359-ara-lb-again/'
src = {}
for f in ('renders-real-needs-held435.jsonl', 'renders-real-needs-held435b.jsonl'):
    for l in open(A + f):
        x = json.loads(l); src[(x['id'], x['role'])] = x
NAME = {'presentation': 'Intro', 'known': 'English', 'target1': 'voice 1', 'target2': 'voice 2'}
items = []  # (item, course, row, role, text, audio_id, how)
for o in json.load(open(D + '/ara/batches/01-links.json'))['ops']:
    x = src[(o['phrase_id'], o['slot'])]
    how = x.get('source') if x.get('ok') and x.get('audioId') == o['audio_id'] else 'existing English clip'
    items.append((1, 'ara_lb_for_eng', o['phrase_id'].split(':')[-1], o['slot'], x['text'], o['audio_id'], how))
for l in open(D + '/deu/results/deu_for_eng.jsonl'):
    x = json.loads(l)
    if x.get('link', {}).get('ok'):
        items.append((2, 'deu_for_eng', x['row'], x['role'], x['text'], x['render']['audioId'], x['render']['source']))
intro = json.load(open(D + '/kor/intro-render.json'))
items += [(3, 'kor_for_eng', 'S0634L03', 'known', 'one', '1997ac2f-67d6-47dc-8861-77cfd24e6196', 'library (was "one one")'),
          (3, 'kor_for_eng', 'S0634L03', 'presentation', "The Korean for: 'one', is:", intro['audioId'], 'rendered intro')]
RO = {'presentation': 0, 'known': 1, 'target1': 2, 'target2': 3}
items.sort(key=lambda i: (i[0], i[2], RO[i[3]]))
clips = []
for it, c, row, role, text, aid, how in items:
    dest = os.path.join(out_dir, aid + '.mp3')
    if not os.path.exists(dest):
        req = urllib.request.Request(f"http://localhost:3470/api/production/{c}/audio/{aid}/url", headers={'x-agent-id': 'kai-435-small-applies'})
        urllib.request.urlretrieve(json.load(urllib.request.urlopen(req, timeout=60))['url'], dest)
    clips.append({'label': f"{it} · {c} {row} {NAME[role]}: {text} [{aid[:8]}, {how}]", 'file': os.path.abspath(dest)})
json.dump({'title': 'cs #435 small applies — new and linked clips — UNHEARD',
           'intro': ('UNHEARD. Numbered by item. 1 = ara_lb_for_eng: the 46 again/تاني slots #390·AQ held over its cap (plan d/0a5cf499). '
                     '2 = deu_for_eng: the 7 silent slots, in the course voices (Viktoria / Nico / Tom-006). '
                     "3 = kor_for_eng S0634L03: label 'one one' → 'one' (하나), English clip from the library plus a new intro. "
                     "S0624L03 'please' was NOT changed (held: 'thank you' is already taught as 고마워요 at S0073)."),
           'review': False, 'clips': clips}, open(spec, 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(clips), 'clips', Counter(i[0] for i in items))
