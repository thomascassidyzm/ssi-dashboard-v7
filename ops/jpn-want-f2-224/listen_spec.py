"""cs #224: listening-page spec for clip-page.cjs — new Japanese seed + LEGO clips (both voices), a sample of re-voiced
practice rows, and a sample of Part 1 English cues; downloaded through Popty GET /api/production/jpn_for_eng/audio/:uuid/url.
usage: python3 -I listen_spec.py <out_dir> <spec.json>"""
import json, os, sys, urllib.request, re
H = os.path.dirname(os.path.abspath(__file__)); out, spec = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
R = [json.loads(l) for l in open(f'{H}/audio.jsonl') if l.strip()]
R = [r for r in R if r.get('ok') and r.get('audioId')]
sp = json.load(open(f'{H}/part2-spec.json')); applied = [s for s in sp if s[0] != '_' and os.path.exists(f'{H}/undo-ops-part2-{s}.json')]
en = {p['phrase_id'].split(':')[1]: p['set']['known_text'] for p in json.load(open(f'{H}/ops-part1.json'))}
pick = []
for s in applied:
    v = sp[s]; keys = [f'S{s}', v['lego']['id']] + [k for k in list(v['phrases'])[:12] if not re.search(r'C\d\d$', k)][2:5]
    for k in keys:
        for role in ('target1', 'target2') if k in (f'S{s}', v['lego']['id']) else ('target1',):
            r = next((r for r in R if r['key'] == k and r['role'] == role), None)
            if r: pick.append((f"S{s} · {k} · {role} · {r['text']} · {r['audioId'][:8]}", r['audioId']))
for k in list(en)[::5]:
    r = next((r for r in R if r['key'] == k and r['role'] == 'known'), None)
    if r: pick.append((f"Part 1 English · {k} · \"{r['text']}\" · {r['audioId'][:8]}", r['audioId']))
clips = []
for label, a in pick:
    req = urllib.request.Request(f"http://localhost:3470/api/production/jpn_for_eng/audio/{a}/url", headers={'x-agent-id': 'kai-224-jpn-want'})
    url = json.load(urllib.request.urlopen(req, timeout=60))['url']; dest = os.path.join(out, f'{a}.mp3'); urllib.request.urlretrieve(url, dest)
    clips.append({'label': label, 'file': os.path.abspath(dest)})
json.dump({'title': 'jpn_for_eng want F2 (#224, 1 Dec): new Japanese seed/LEGO clips + samples, UNHEARD',
           'intro': 'New Japanese for the re-translated seeds (S291 といいな, S88 準備できてない, S102 言おうとしてる, S151 といいなと思ってた), their LEGOs in both voices, three basket rows each, and a sample of the Part 1 English cues now saying want. UNHEARD: Kai\'s ear is the check.',
           'review': True, 'clips': clips}, open(spec, 'w'), ensure_ascii=False, indent=1)
print(len(clips), 'clips')
