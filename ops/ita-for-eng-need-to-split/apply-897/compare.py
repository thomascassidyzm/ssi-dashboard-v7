#!/usr/bin/env python3
"""cs #897: compare the #498 change list against LIVE ita_for_eng (Popty reads only).

  python3 compare.py <seeds.json from GET /api/production/ita_for_eng/seeds> <intros-live.jsonl> > live-compare.json

intros-live.jsonl = one line per intro LEGO from GET /api/production/ita_for_eng/presentation/<lego>.
Each row comes out as: match (live == plan before), drift (live differs; HOLD unless re-derived), gone, or
already (live already == plan after). Italian is compared too: a changed Italian is drift.
"""
import json, re, sys

seeds = json.load(open(sys.argv[1]))['seeds']
intros = {j['lego']: j for j in map(json.loads, open(sys.argv[2]))}
rows = json.load(open(__file__.rsplit('/', 2)[0] + '/change-list.json'))['rows']

S, L, P = {}, {}, {}
for s in seeds:
    S[s['seed_number']] = s
    for l in s.get('legos') or []:
        L[l['lego_id']] = l
        for p in l.get('basket_phrases') or []:
            P[p['id'].split(':')[-1]] = p

def strip_breaks(t):
    return re.sub(r'\s*<break[^>]*/>', '', t or '').strip()

out = []
for r in rows:
    kind = r['row_type']
    if kind == 'seed':
        live = S.get(r['seed']); lk = live and live['known_text']; lt = live and live['target_text']; aid = live and live['known_audio_id']
    elif kind == 'lego':
        live = L.get(r['lego']); lk = live and live['known_text']; lt = live and live['target_text']; aid = live and live['known_audio_id']
    elif kind == 'intro':
        live = intros.get(r['lego']); lk = live and strip_breaks(live['text']); lt = L.get(r['lego'], {}).get('target_text'); aid = live and live['audio_id']
    else:
        live = P.get(r['id']); lk = live and live['known_text']; lt = live and live['target_text']; aid = live and live['known_audio_id']
    if not live:
        state = 'gone'
    elif lk == r['known_new']:
        state = 'already'
    elif lk == r['known_old'] and (kind == 'intro' or lt == r['target_unchanged']):
        state = 'match'
    else:
        state = 'drift'
    out.append({**r, 'state': state, 'live_known': lk, 'live_target': lt, 'live_known_audio_id': aid,
                'live_uuid': live and live.get('id')})

json.dump(out, sys.stdout, indent=1, ensure_ascii=False)
