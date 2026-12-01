#!/usr/bin/env python3
"""cs #219 — the (role, text) -> course_audio id map the ops link to.
Sources: renders.jsonl (the render door's real answers: library hit or new render) and, for texts the door refused
EXISTS_IN_LANGUAGE (already recorded in Chinese in another course), that existing clip in the course's
voice of record for Chinese, azure_zh-CN-XiaochenNeural (5,958 of this course's clips) — linked, never re-rendered.
Anything else unresolved is printed and left out (its ops then fail to resolve: held)."""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
amap, missing = {}, []
for l in open(os.path.join(HERE, 'renders.jsonl')):
    x = json.loads(l); r = x['res']; q = x['req']
    if r.get('ok') and r.get('audioId'):
        amap[f"{q['role']}|{q['text']}"] = r['audioId']
PREF = {'known': ['azure_zh-CN-XiaochenNeural', 'zh-CN-XiaochenNeural', 'xai_ara'], 'target1': ['azure_it-IT-ElsaNeural'],
        'target2': ['azure_it-IT-BenignoNeural', 'azure_it-IT-LisandroNeural', 'azure_it-IT-ElsaNeural']}
fallback = []
for src in ('renders.jsonl', 'dryrun.jsonl'):
  for l in open(os.path.join(HERE, src)):
    x = json.loads(l); r = x['res']; q = x['req']; k = f"{q['role']}|{q['text']}"
    if k in amap or r.get('code') != 'EXISTS_IN_LANGUAGE': continue
    ex = r.get('existing') or [{'audioId': a, 'voiceId': v} for a, v in __import__('re').findall(r'([0-9a-f-]{36}) \(voice ([^,]+),', r.get('error', ''))]
    for v in PREF[q['role']]:
        hit = [e for e in ex if e['voiceId'] == v]
        if hit:
            amap[k] = hit[0]['audioId']
            if q['role'] == 'target2' and v == 'azure_it-IT-ElsaNeural': fallback.append(k)
            break
print('target2 slots on a female clip (no male clip of these words exists):', fallback)
for l in open(os.path.join(HERE, 'dryrun.jsonl')):
    x = json.loads(l); r = x['res']; q = x['req']; k = f"{q['role']}|{q['text']}"
    if k in amap: continue
    if r.get('code') == 'EXISTS_IN_LANGUAGE':
        xs = [e for e in r.get('existing', []) if e['voiceId'] == 'azure_zh-CN-XiaochenNeural' and e['side'] == 'known']
        if xs: amap[k] = xs[0]['audioId']; continue
    if not (r.get('ok') and r.get('source') == 'library' and r.get('audioId')):
        missing.append(k)
    else:
        amap[k] = r['audioId']
need = {f'{a}|{b}' for a, b in json.load(open(os.path.join(HERE, 'clips-needed.json')))}
missing = sorted(need - set(amap))
json.dump(amap, open(os.path.join(HERE, 'audio-map.json'), 'w'), ensure_ascii=False, indent=1)
print('resolved', len(amap & need if isinstance(amap, set) else [k for k in amap if k in need]), 'of', len(need), 'missing', missing)
