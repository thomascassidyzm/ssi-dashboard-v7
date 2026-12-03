#!/usr/bin/env python3
"""cs #308·AO — turn plan.json + a live seeds dump into Popty edit-batch bodies and a render list. PURE: reads files, no
network, no database. argv: <course> <dump.json>. Writes text-<course>-<n>.json (<=100 ops each: lego.insert, phrase.insert,
phrase.update, phrase.delete, each with expect), links-<course>.json (existing clips: moved rows, seed sentence) and
renders-<course>.json (every slot that needs new audio: role, text, knownText for targets, lego for LEGO/presentation)."""
import json, sys
c, dump = sys.argv[1], sys.argv[2]
plan = json.load(open('plan.json')); P = plan['courses'][c]
d = json.load(open(dump)); L, R, S = {}, {}, {}
for s in d['seeds']:
    S[s['seed_number']] = s
    for l in s['legos']:
        L[l['lego_id']] = l
        for p in l['basket_phrases']: R[p['id'].split(':')[1]] = p
SRC = f"cs #308·AO card 5 (Kai YES 3 Dec 10:14Z)"
KAI = plan['approval']
ops, links, renders = [], [], []
def prow(lid, seed, idx, rid, role, known, target, pos, bare=False):
    return {'op': 'phrase.insert', 'row': {'id': f"{c}:{lid}{rid}", 'course_code': c, 'seed_number': seed, 'lego_index': idx,
            'position': pos, 'known_text': known, 'target_text': target, 'phrase_role': role, 'status': 'draft', 'introduce': True,
            'metadata': {'format': 'build_use', 'source': SRC, **({'buildup': 'lego'} if bare else {})},
            'connected_lego_ids': [], 'lego_position': 'middle', 'word_count': len(target.split()), 'lego_count': 1}}
LX = P.get('link_existing', {})
def need(kind, key, role, text, known=None, lego=None):
    if role in LX.get(key, {}): links.append({('lego_id' if kind == 'lego' else 'phrase_id'): (key if kind == 'lego' else f"{c}:{key}"), 'from': 'existing same-course clip', role: LX[key][role]}); return
    renders.append({'target': kind, 'key': key, 'role': role, 'text': text, **({'knownText': known} if known else {}), **({'lego': lego} if lego else {})})
def need_row(pid, known, target, sides=('known', 'target1', 'target2')):
    for s in sides: need('phrase', pid, s, known if s == 'known' else target, None if s == 'known' else known)
def clips(src):
    o = S[int(src.split(':')[1])] if src.startswith('seed:') else R[src]
    return {s: o.get(s + '_audio_id') for s in ('known', 'target1', 'target2')}
for nl in P['new_legos']:
    lid = f"S{nl['seed']:04d}L{nl['idx']:02d}"
    ops.append({'op': 'lego.insert', 'row': {'seed_number': nl['seed'], 'lego_index': nl['idx'], 'known_text': nl['known'], 'target_text': nl['target'],
                'type': nl['type'], 'is_new': True, 'components': nl['components'] or None, 'status': 'draft'}})
    for s in ('known', 'target1', 'target2'): need('lego', lid, s, nl['known'] if s == 'known' else nl['target'], None if s == 'known' else nl['known'], lid)
    need('lego', lid, 'presentation', nl['intro'], None, lid)
    for i, r in enumerate(nl['rows'], 1):
        pid = f"{lid}{r['id']}"
        if r.get('replaces'):
            old = R[r['replaces']]
            ops.append({'op': 'phrase.delete', 'phrase_id': f"{c}:{r['replaces']}", 'expect': {'known_text': old['known_text'], 'target_text': old['target_text']}})
        ops.append(prow(lid, nl['seed'], nl['idx'], r['id'], r['role'], r['known'], r['target'], i, r.get('bare')))
        if r.get('clips_from'):
            k = clips(r['clips_from']); links.append({'phrase_id': f"{c}:{pid}", 'from': r['clips_from'], **k})
            missing = [s for s in k if not k[s]]
            if missing: need_row(pid, r['known'], r['target'], missing)
        else: need_row(pid, r['known'], r['target'])
for r in P['new_rows']:
    lid = r['lego']; l = L[lid]; pos = max((p['position'] or 0) for p in l['basket_phrases']) + 1 + sum(1 for x in P['new_rows'] if x['lego'] == lid and P['new_rows'].index(x) < P['new_rows'].index(r))
    ops.append(prow(lid, l['seed_number'], l['lego_index'], r['id'], r['role'], r['known'], r['target'], pos))
    need_row(lid + r['id'], r['known'], r['target'])
for e in P['edits']:
    (k0, t0), (k1, t1) = e['from'], e['to']
    ops.append({'op': 'phrase.update', 'phrase_id': f"{c}:{e['id']}", 'expect': {'known_text': k0, 'target_text': t0}, 'set': {'known_text': k1, 'target_text': t1}})
    need_row(e['id'], k1, t1, (('known',) if k1 != k0 else ()) + (('target1', 'target2') if t1 != t0 else ()))
for g in P['deletes']:
    for i in g['ids']:
        p = R[i]; ops.append({'op': 'phrase.delete', 'phrase_id': f"{c}:{i}", 'expect': {'known_text': p['known_text'], 'target_text': p['target_text']}})
n = 0
for k in range(0, len(ops), 100):
    n += 1; json.dump({'ops': ops[k:k + 100], 'kai_go': KAI, 'reason': f"{SRC}: untaught-word clusters, {c} (L27 at earliest seed, else K15 reword/delete)"}, open(f"text-{c}-{n}.json", 'w'), ensure_ascii=False, indent=1)
json.dump(links, open(f"links-{c}.json", 'w'), ensure_ascii=False, indent=1)
json.dump(renders, open(f"renders-{c}.json", 'w'), ensure_ascii=False, indent=1)
print(c, 'ops', len(ops), 'batches', n, 'links', len(links), 'renders', len(renders), 'chars', sum(len(r['text']) for r in renders))
