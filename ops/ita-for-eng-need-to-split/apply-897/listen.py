#!/usr/bin/env python3
"""cs #897: listening-page spec — all seeds, LEGOs, intros, then ~40 phrases spread across persons (+ the 7 reverse rows).
  python3 listen.py <outdir for mp3s> > listen-spec.json   (clips fetched from the audio bucket by s3Key)"""
import json, os, re, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); out = sys.argv[1]; os.makedirs(out, exist_ok=True)
key = {}
for l in open(os.path.join(HERE, 'renders.jsonl')):
    d = json.loads(l)
    if d['res'].get('audioId') and d['res'].get('s3Key'): key[d['res']['audioId']] = d['res']['s3Key']
rows = json.load(open(os.path.join(HERE, 'results.json')))['rows']
pick = [r for k in ('seed', 'lego', 'intro') for r in rows if r['kind'] == k]
person = lambda e: next((p for p, rx in [('reverse', r'needed to|need to'), ('I', r"\bI\b"), ('we', r'\bwe\b'), ('you', r'\byou\b'),
                                          ('he/she', r'\b(he|she)\b'), ('they', r'\bthey\b')] if re.search(rx, e)), 'other')
phr = [r for r in rows if r['kind'] in ('use', 'build', 'component')]
by = {}
for r in phr: by.setdefault(person(r['after']), []).append(r)
quota = {'reverse': 7, 'I': 7, 'we': 9, 'you': 5, 'he/she': 7, 'they': 6}
for p, q in quota.items():
    lst = by.get(p, []); step = max(1, len(lst) // q); pick += lst[::step][:q]
clips = []
for i, r in enumerate(pick):
    f = os.path.join(out, f'{i + 1:03d}.mp3')
    if not os.path.exists(f):
        with urllib.request.urlopen('https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/' + key[r['clip']]) as res: open(f, 'wb').write(res.read())
    clips.append({'label': f"{r['id']} — {r['after']} | {r['italian']}", 'file': f})
print(json.dumps({'title': 'ita_for_eng need to / have to split (cs #897): new English clips — UNHEARD',
  'intro': f'{len(clips)} of the 368 changed English lines: all 20 seeds, 15 LEGOs, 29 intros, then phrases spread across I / we / you / he-she / they and the 7 "needed to" rows over avere bisogno di. Italian unchanged. UNHEARD: nobody has listened yet. Flag anything that sounds wrong.',
  'review': True, 'clips': clips}, ensure_ascii=False, indent=1))
