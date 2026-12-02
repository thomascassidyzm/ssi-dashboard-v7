#!/usr/bin/env python3
"""cs #897 read-back: every planned row against a fresh live read (Popty GET routes only).

  python3 readback.py <seeds.json> <intros.jsonl> → results.json + results.md + listen-spec.json

Per row: the clip this job linked (last successful applied-*.json note; intros: last bound render) and the live state.
ok        live English == the new English AND live known/presentation clip == the clip this job linked
moved-on  live English differs: another job edited the row after this one (listed with its live text)
silent    live English is new but the clip slot is empty or holds a different clip
Chars = every real render this job made (renders.jsonl, dryRun false), including clips made before a batch Popty refused.
"""
import glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
seeds = json.load(open(sys.argv[1]))['seeds']
intros = {j['lego']: j for j in map(json.loads, open(sys.argv[2]))}
plan = json.load(open(os.path.join(HERE, 'live-plan.json')))

S, L, P = {}, {}, {}
for s in seeds:
    S[s['seed_number']] = s
    for l in s.get('legos') or []:
        L[l['lego_id']] = l
        for p in l.get('basket_phrases') or []:
            P[p['id'].split(':')[-1]] = p

linked = {}
for f in sorted(glob.glob(os.path.join(HERE, 'applied-*.json')), key=os.path.getmtime):
    a = json.load(open(f))
    if a['status'] != 200:
        continue
    for n in a['notes']:
        if n.get('clip'):
            linked[n['id']] = {**n, 'event': a['response'].get('event_id')}
chars, renders = 0, 0
for line in open(os.path.join(HERE, 'renders.jsonl')):
    d = json.loads(line)
    if d['req'].get('dryRun'):
        continue
    if d['status'] == 200 and d['res'].get('ok'):
        renders += 1
        chars += d['res'].get('charsSpent') or 0
        if d['kind'] == 'intro' and d['res'].get('legoLinked'):
            linked[d['id']] = {'id': d['id'], 'clip': d['res']['audioId'], 'source': d['res'].get('source'),
                               'event': d['res'].get('editEventId'), 'approval': bool(d['req'].get('approval'))}

strip = lambda t: re.sub(r'\s*<break[^>]*/>', '', t or '').strip()
rows = []
for r in plan['apply']:
    k = r['row_type']
    if k == 'seed':
        live = S.get(r['seed']); lk, aid = live and live['known_text'], live and live['known_audio_id']
    elif k == 'lego':
        live = L.get(r['lego']); lk, aid = live and live['known_text'], live and live['known_audio_id']
    elif k == 'intro':
        live = intros.get(r['lego']); lk, aid = live and strip(live['text']), live and live['audio_id']
    else:
        live = P.get(r['id']); lk, aid = live and live['known_text'], live and live['known_audio_id']
    mine = linked.get(r['id'], {})
    if lk == r['known_new'] and aid and aid == mine.get('clip'):
        st = 'ok'
    elif lk == r['known_new']:
        st = 'silent' if not aid else 'ok-other-clip'
    else:
        st = 'moved-on'
    rows.append({'id': r['id'], 'kind': k, 'seed': r['seed'], 'lego': r['lego'], 'before': r['known_old'],
                 'after': r['known_new'], 'italian': r['target_unchanged'], 'live_now': lk, 'clip': aid,
                 'my_clip': mine.get('clip'), 'source': mine.get('source'), 'event': mine.get('event'),
                 'rederived': bool(r.get('rederived')), 'status': st})

out = {'rows': rows, 'dropped': plan['dropped'], 'flags': plan['flags'], 'chars_spent': chars, 'real_renders': renders}
json.dump(out, open(os.path.join(HERE, 'results.json'), 'w'), indent=1, ensure_ascii=False)
from collections import Counter
print(Counter(r['status'] for r in rows), Counter(r['kind'] for r in rows), 'chars', chars, 'renders', renders)
for r in rows:
    if r['status'] != 'ok':
        print(r['status'], r['id'], '|', r['after'], '| live:', r['live_now'], r['clip'], r['my_clip'])
