#!/usr/bin/env python3
"""cs #300 — live pre-check (0 chars) of the #193 plan against a fresh GET :3470/api/production/spa_for_zho/seeds.
argv: <plan.json> <live.json> <out.json>.
Applies (Kai 'Y' 3 Dec 09:44Z): every DROP / THERE row and KEEP S0276L01 #4 whose text changes; 19 deletes (18 DUP + S0246L01U03);
the 2 LEGO known-text fixes. HELD by ruling: the 4 AMBIGUOUS 来/来了 rows. Everything else in the plan is KEEP (no write).
An item is held if its live known/target/role differs from the plan's 'zh'/'es', it is gone, or (a DUP delete) the sibling it
duplicates is not live with the same Chinese AND Spanish. Also reports the silent count (any empty known/target1/target2 slot)."""
import json, re, sys, unicodedata
from load_live import load
plan = json.load(open(sys.argv[1])); S, L, P = load(sys.argv[2])
ROLE = {'use': 'use', 'build': 'build', 'component': 'component'}
fold = lambda t: re.sub(r'[\s\.\,\!\?¿¡。，！？、]+', ' ', unicodedata.normalize('NFC', t or '')).strip().lower()
out = {'apply_update': [], 'apply_delete': [], 'apply_lego': [], 'held_ruling': [], 'held_drift': [], 'keep_nochange': 0}
for r in plan:
    pid = r['id'].split(':', 1)[1] if r['kind'] == 'phrase' else None
    if r['cls'] == 'AMBIGUOUS':
        out['held_ruling'].append({'id': pid, 'why': 'AMBIGUOUS 来/来了 — Kai: held for a later look'}); continue
    delete = r.get('dupcls') == 'DUP' or r['new_es'] == 'DELETE'
    if not delete and r['new_es'] == r['es'] and r['new_zh'] == r['zh']:
        out['keep_nochange'] += 1; continue
    assert r['kind'] == 'phrase', r
    got = P.get(pid)
    if not got: out['held_drift'].append({'id': pid, 'drift': 'row gone'}); continue
    s, l, p = got
    diff = {k: [want, have] for k, want, have in (('known_text', r['zh'], p['known_text']), ('target_text', r['es'], p['target_text']),
                                                    ('phrase_role', r['role'], p['phrase_role'])) if want != have}
    if diff: out['held_drift'].append({'id': pid, 'drift': diff}); continue
    item = {'id': pid, 'cls': r['cls'], 'known': p['known_text'], 'target': p['target_text'], 'role': p['phrase_role']}
    if delete:
        if r['new_es'] != 'DELETE':  # DUP: a sibling in the same basket must still carry exactly (zh, new_es)
            sib = [q for q in l['basket_phrases'] if q['id'] != p['id'] and fold(q['known_text']) == fold(r['new_zh'])
                   and fold(q['target_text']) == fold(r['new_es'])]
            if not sib: out['held_drift'].append({'id': pid, 'drift': 'DUP sibling not live: ' + r['dup']}); continue
            item['sibling'] = sib[0]['id']
        out['apply_delete'].append(item)
    else:
        item.update({'new_known': r['new_zh'], 'new_target': r['new_es']}); out['apply_update'].append(item)
# the 2 LEGO fixes (plan md, 'The two LEGOs')
for lid, old_k, new_k, tgt in (('S0051L03', '西班牙语', '朋友', 'amigo'), ('S0122L02', '主意', '好', 'buena')):
    got = L.get(lid)
    if not got or got[1]['known_text'] != old_k or got[1]['target_text'] != tgt:
        out['held_drift'].append({'id': lid, 'drift': {'known/target': [[old_k, tgt], got and [got[1]['known_text'], got[1]['target_text']]]}}); continue
    out['apply_lego'].append({'id': lid, 'known': old_k, 'target': tgt, 'is_new': got[1]['is_new'], 'new_known': new_k})
# silent count: every row/LEGO/seed with an empty known/target1/target2 slot
sil = {'seeds': 0, 'legos': 0, 'phrases': 0}
for s in S.values():
    sil['seeds'] += any(not s.get(f'{x}_audio_id') for x in ('known', 'target1', 'target2'))
for _, l in L.values():
    sil['legos'] += any(not l.get(f'{x}_audio_id') for x in ('known', 'target1', 'target2'))
for *_, p in P.values():
    sil['phrases'] += any(not p.get(f'{x}_audio_id') for x in ('known', 'target1', 'target2'))
out['silent'] = sil
json.dump(out, open(sys.argv[3], 'w'), ensure_ascii=False, indent=1)
print({k: (len(v) if isinstance(v, list) else v) for k, v in out.items()})
for h in out['held_drift']: print('DRIFT', json.dumps(h, ensure_ascii=False))
