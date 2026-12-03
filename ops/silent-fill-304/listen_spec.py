"""cs #304·AO: listening-page spec for clip-page.cjs — every new spa/zho clip, a spread of ara and deu (cap ~40), downloaded
through Popty's GET /api/production/:course/audio/:uuid/url. usage: python3 -I listen_spec.py <out_dir> <spec.json>"""
import json, os, sys, glob, urllib.request
H = os.path.dirname(os.path.abspath(__file__)); out_dir, spec = sys.argv[1], sys.argv[2]; os.makedirs(out_dir, exist_ok=True)
VOICE = {'spa_for_eng': ('Maite', 'Thiago'), 'zho_for_eng': ('Shuwen', 'Hao'), 'ara_for_eng': ('Maryam', 'Hassan'), 'deu_for_eng': ('Viktoria', 'Nico')}
R = {}
for f in sorted(glob.glob(f'{H}/results/*.jsonl')):
    b = os.path.basename(f)
    if b.startswith(('probe-', 'link-', 'relink-')): continue
    for l in open(f):
        r = json.loads(l); rd = r.get('render') or {}
        if rd.get('ok') and rd.get('source') == 'rendered' and rd.get('audioId'):
            c = r['key'].split(':')[0]; R.setdefault(c, []).append(r)
pick = R.get('spa_for_eng', []) + R.get('zho_for_eng', []) + R.get('ara_for_eng', [])[::10] + R.get('deu_for_eng', [])[::25]
clips = []
for r in pick:
    c = r['key'].split(':')[0]; a = r['render']['audioId']
    req = urllib.request.Request(f"http://localhost:3470/api/production/{c}/audio/{a}/url", headers={'x-agent-id': 'kai-304-AO'})
    url = json.load(urllib.request.urlopen(req, timeout=60)).get('url'); dest = os.path.join(out_dir, f"{a}.mp3")
    urllib.request.urlretrieve(url, dest)
    v = {'target1': VOICE[c][0], 'target2': VOICE[c][1], 'known': 'Tom-006'}[r['role']]
    clips.append({'label': f"{c} {r['row']} · {r['role']} {v} · {r['text']} · {a[:8]}", 'file': os.path.abspath(dest)})
json.dump({'title': 'Card 1 silent slots filled, deu/ara/zho/spa_for_eng (#304·AO, 3 Dec): sample, UNHEARD',
           'intro': 'Practice rows that played no audio, now recorded once in each course\'s Cartesia cast voice (Kai YES 3 Dec 10:01Z, card 1). All new Spanish and Chinese clips, every 10th Arabic, every 25th German. UNHEARD: Kai\'s ear is the check.',
           'review': True, 'clips': clips}, open(spec, 'w'), ensure_ascii=False, indent=1)
print(len(clips), 'clips')
