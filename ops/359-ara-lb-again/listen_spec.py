#!/usr/bin/env python3
# cs #423 (next link of #390·AQ): listen-page spec for clip-page.cjs — every clip this job linked (batches/12-links-*.json:
# rendered, library, or an existing eng clip for an EXISTS_IN_LANGUAGE known slot) plus the spliced intro, ordered by seed,
# labelled with the row text. Read-only: clip urls from Popty's audio url route, no DB code, no renders.
#   python3 listen_spec.py <clip dir> <spec out>
import json, glob, os, re, sys, urllib.request
D = os.path.dirname(os.path.abspath(__file__)); out_dir, spec = sys.argv[1], sys.argv[2]; os.makedirs(out_dir, exist_ok=True)
C = 'ara_lb_for_eng'
rows = {}  # (id, role) -> last answer (a success wins over an earlier refusal), as links.py
for f in sorted(glob.glob(D + '/renders-real*.jsonl')):
    if f.endswith('-dry.jsonl'): continue
    for l in open(f):
        x = json.loads(l); k = (x['id'], x['role'])
        if k not in rows or not rows[k].get('ok'): rows[k] = x
ops = [o for f in sorted(glob.glob(D + '/batches/12-links-*.json')) for o in json.load(open(f))['ops']]
intro = json.loads(open(D + '/renders-intro.jsonl').readline())
items = []
for o in ops:
    rid = o.get('phrase_id') or o['lego_id']; x = rows[(rid, o['slot'])]
    src = x.get('source') if x.get('ok') and x.get('audioId') == o['audio_id'] else 'existing eng clip (EXISTS_IN_LANGUAGE)'
    items.append((rid.split(':')[-1], o['slot'], x['text'], o['audio_id'], src))
items.append(('S0490L04', 'presentation', intro['text'], intro['audioId'], 'spliced intro'))
RO = {'presentation': 0, 'known': 1, 'target1': 2, 'target2': 3}
items.sort(key=lambda i: (i[0][:5], i[0], RO[i[1]]))
NAME = {'presentation': 'Intro', 'known': 'English', 'target1': 'Arabic voice 1', 'target2': 'Arabic voice 2'}
clips = []
for rid, role, text, aid, src in items:
    dest = os.path.join(out_dir, aid + '.mp3')
    if not os.path.exists(dest):
        req = urllib.request.Request(f"http://localhost:3470/api/production/{C}/audio/{aid}/url", headers={'x-agent-id': 'kai-423-ara-lb-listen'})
        urllib.request.urlretrieve(json.load(urllib.request.urlopen(req, timeout=60))['url'], dest)
    seed = 'Seed ' + str(int(rid[1:5]))
    clips.append({'label': f"{seed} · {rid} {NAME[role]}: {text} [{aid[:8]}, {src}]", 'file': os.path.abspath(dest)})
json.dump({'title': 'ara_lb_for_eng again/تاني — new and linked clips (cs #359·AQ / #390·AQ) — UNHEARD',
           'intro': ('UNHEARD. Every clip linked by the again/تاني pass (plan d/0a5cf499), grouped by seed, each labelled with its row text: '
                     'new Cartesia renders, library clips, existing English clips for known slots, and the spliced intro for the new LEGO S0490L04 '
                     "'again' / تاني. 6,709 chars spent. 46 slots (679 chars) are still silent, held over budget for Kai's Y/N — they are not on this page."),
           'review': False, 'clips': clips}, open(spec, 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(clips), 'clips', Counter(i[4] for i in items))
