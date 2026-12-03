#!/usr/bin/env python3
# cs #200: listening-page spec for every new clip. The s3Key comes from a dry-run ask to the ONE audio route
# (tools/audio/render.cjs --dry-run: a library hit answers audioId + s3Key, 0 chars); the clip must be the one in
# renders.jsonl, else it is left off and listed. Files fetched from the audio bucket.  listen.py <mp3 dir> > listen-spec.json
import json, os, subprocess, sys, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); out = sys.argv[1]; os.makedirs(out, exist_ok=True)
rb = json.load(open(os.path.join(HERE, 'readback.json')))
rows_for = {}
for r in rb:
    if r.get('new_clip'): rows_for.setdefault(r['new_clip'], []).append(r)
clips, odd = [], []
for i, l in enumerate(open(os.path.join(HERE, 'renders.jsonl'))):
    r = json.loads(l)
    args = ['node', os.path.join(ROOT, 'tools/audio/render.cjs'), '--course', 'ita_for_eng', '--role', r['role'], '--text', r['text'],
            '--purpose', 'cs #200 listening page: clip key lookup (dry run)', '--job', '#200', '--dry-run']
    a = json.loads(subprocess.run(args, capture_output=True, text=True, env={**os.environ, 'AGENT_ID': 'kai-cs-200'}).stdout)
    if a.get('audioId') != r['audioId'] or not a.get('s3Key'): odd.append((r['text'], r['audioId'], a.get('audioId'))); continue
    f = os.path.join(out, f"{i + 1:03d}.mp3")
    if not os.path.exists(f):
        with urllib.request.urlopen('https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/' + a['s3Key']) as res: open(f, 'wb').write(res.read())
    used = rows_for.get(r['audioId'], [])
    ita = used[0].get('italian') if used and used[0].get('italian') else ''
    ids = ', '.join(u['id'] for u in used)
    clips.append({'label': f"{r['text']} — {ita} [{r['audioId'][:8]}] ({ids})", 'file': f})
print(json.dumps({'title': "ita_for_eng non riesco a → I'm not able to (cs #200): new English clips — UNHEARD",
  'intro': f"{len(clips)} new English clips (45 lines + the 2 intros, no 'as in'), in the course's own English voice. Italian unchanged. UNHEARD: nobody has listened yet. Flag anything that sounds wrong.",
  'review': True, 'clips': clips}, ensure_ascii=False, indent=1))
for o in odd: print('NOT ON PAGE (clip lookup differs):', o, file=sys.stderr)
