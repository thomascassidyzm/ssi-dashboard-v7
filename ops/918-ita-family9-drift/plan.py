#!/usr/bin/env python3
# cs #921: turn decisions.py into Popty edit-batch ops. Reads ONLY a saved Popty read
# (GET :3470/api/production/ita_for_eng/seeds); writes plan.json. No database code; the batch is posted with curl.
#   plan.py <seeds.json> [renders.jsonl]   -> plan.json  (with renders.jsonl: adds the audio.link ops)
import json, sys, os, re
import decisions as D

HERE = os.path.dirname(os.path.abspath(__file__))
live = json.load(open(sys.argv[1]))
clips = {}
if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
    for line in open(sys.argv[2]):
        r = json.loads(line)
        if r.get('ok') and r.get('audioId'): clips[(r['role'], r['text'])] = r['audioId']
        elif r.get('linkExisting'): clips[(r['role'], r['text'])] = r['linkExisting']  # EXISTS_IN_LANGUAGE: the clip the route named

S = {s['seed_id']: s for s in live['seeds']}
L = {l['lego_id']: l for s in live['seeds'] for l in s['legos']}
P = {p['id'].split(':')[1]: p for l in L.values() for p in l['basket_phrases']}
intro = lambda k: f"The Italian for: '{k}', is:"
ops, renders, held, rows = [], {}, [], []

def want(role, text, slot):
    renders.setdefault((role, text), []).append(slot)

for sid, new in D.SEED.items():
    s = S[sid]
    if s['known_text'] == new: held.append({'id': sid, 'why': 'already says it'}); continue
    ops.append({'op': 'seed.update', 'seed_number': s['seed_number'], 'set': {'known_text': new},
                'expect': {'known_text': s['known_text'], 'target_text': s['target_text']}})
    want('known', new, {'target': 'seed', 'seed_number': s['seed_number']})
    rows.append({'id': sid, 'kind': 'seed', 'old': s['known_text'], 'new': new, 'target': s['target_text'], 'approved_at': s['approved_at']})
    pid = D.SEEDROW.get(sid)
    if pid:
        p = P[pid]
        if p['target_text'] != s['target_text'] and re.sub(r'[^\w ]', '', p['target_text']) != re.sub(r'[^\w ]', '', s['target_text']):
            held.append({'id': pid, 'why': f"seed row Italian differs: {p['target_text']}"}); continue
        ops.append({'op': 'phrase.update', 'phrase_id': p['id'], 'set': {'known_text': new},
                    'expect': {'known_text': p['known_text'], 'target_text': p['target_text']}})
        want('known', new, {'target': 'phrase', 'phrase_id': p['id']})
        rows.append({'id': pid, 'kind': 'seed row', 'old': p['known_text'], 'new': new, 'target': p['target_text']})

for pid, new in D.PHRASE.items():
    p = P[pid]
    if p['known_text'] == new: held.append({'id': pid, 'why': 'already says it'}); continue
    ops.append({'op': 'phrase.update', 'phrase_id': p['id'], 'set': {'known_text': new},
                'expect': {'known_text': p['known_text'], 'target_text': p['target_text']}})
    want('known', new, {'target': 'phrase', 'phrase_id': p['id']})
    rows.append({'id': pid, 'kind': 'phrase', 'old': p['known_text'], 'new': new, 'target': p['target_text']})

for lid, f in D.LEGO.items():
    l = L[lid]; st = {}
    for k in ('known_text', 'target_text', 'components'):
        if k in f and l[k] != f[k]: st[k] = f[k]
    if 'target_clips_from' in f:
        src = P[f['target_clips_from']]
        assert src['target_text'] == f['target_text'], (lid, src['target_text'])
        st['target1_audio_id'] = src['target1_audio_id']; st['target2_audio_id'] = src['target2_audio_id']
    if not st: held.append({'id': lid, 'why': 'already as planned'}); continue
    ops.append({'op': 'lego.update', 'lego_id': lid, 'set': st,
                'expect': {'known_text': l['known_text'], 'target_text': l['target_text']}})
    if 'known_text' in st:
        want('known', f['known_text'], {'target': 'lego', 'lego_id': lid, 'slot': 'known'})
        want('presentation', intro(f['known_text']), {'target': 'lego', 'lego_id': lid, 'slot': 'presentation'})
    rows.append({'id': lid, 'kind': 'lego', 'old': f"{l['known_text']} | {l['target_text']} | {json.dumps(l['components'], ensure_ascii=False)}",
                 'new': json.dumps({k: v for k, v in st.items() if not k.endswith('_audio_id')}, ensure_ascii=False), 'target': l['target_text']})

for pid, why in D.DELETE.items():
    p = P.get(pid)
    if not p: held.append({'id': pid, 'why': 'row already gone'}); continue
    ops.append({'op': 'phrase.delete', 'phrase_id': p['id'], 'expect': {'known_text': p['known_text'], 'target_text': p['target_text']}})
    rows.append({'id': pid, 'kind': 'delete', 'old': f"{p['known_text']} | {p['target_text']}", 'new': '(deleted)', 'why': why})

links, missing = [], []
for (role, text), slots in renders.items():
    a = clips.get((role, text))
    for sl in slots:
        if not a: missing.append([role, text]); break
        o = {'op': 'audio.link', 'audio_id': a, 'slot': sl.get('slot', 'known'), **{k: v for k, v in sl.items() if k != 'slot'}}
        links.append(o)
out = {'course': 'ita_for_eng', 'job': '#921', 'ops': ops, 'links': links, 'missing_clips': missing, 'held': held, 'rows': rows,
       'renders': [{'role': r, 'text': t, 'chars': len(t), 'slots': s} for (r, t), s in renders.items()]}
json.dump(out, open(os.path.join(HERE, 'plan.json'), 'w'), ensure_ascii=False, indent=1)
print(f"ops {len(ops)} | links {len(links)} | distinct renders {len(renders)} ({sum(len(t) for _, t in renders)} chars if none in library) | missing clips {len(missing)} | held {len(held)}")
for h in held: print('  HELD', h)
