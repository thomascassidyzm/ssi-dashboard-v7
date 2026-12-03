#!/usr/bin/env python3
"""cs #300 — drift.json + live dump -> Popty edit ops, batches of <=25, each op guarded by `expect` (the live text).
argv: <drift.json> <live.json>. Writes batches/b01.json … and lego.json.
- phrase.update: set known_text/target_text to the plan's new_zh/new_es. When the Spanish changes, the row's decomposition is
  set in the same op with the dropped 'aquí' removed from its (ghost) tile — the door only refreshes tiles for LEGO edits
  (course-edit-ops.cjs, cs #937), so a phrase re-word would otherwise keep a stale ' aquí' tile. The new tiles must concatenate
  to exactly the new Spanish; if they do not, the row is HELD (written to held_tiles.json), never guessed.
- phrase.delete: the 18 DUP rows + S0246L01U03.
- lego.update: S0051L03 西班牙语→朋友, S0122L02 主意→好 (known text only)."""
import json, os, re, sys
from load_live import load
d = json.load(open(sys.argv[1])); S, L, P = load(sys.argv[2])
os.makedirs('batches', exist_ok=True)
ops, held, aligned = [], [], []
def retile(dec, old, new):
    """Remove the one 'aquí' the plan drops. Which one: the last (S0276L01U?? has two; the plan drops the second)."""
    joined = ''.join(b.get('target') or '' for b in dec)
    if joined != old: return None, 'tiles do not concatenate to the live Spanish'
    # locate the dropped span by diffing old vs new: old = new with ' aquí' (or 'aquí ') inserted once
    for pat in (' aquí', 'aquí '):
        i = old.rfind(pat)
        while i >= 0:
            if old[:i] + old[i + len(pat):] == new: break
            i = old.rfind(pat, 0, i)
        if i >= 0: break
    else: return None, 'new Spanish is not the live Spanish minus one aquí'
    # cut [i, i+len) out of the tile stream; the cut must fall inside ghost tiles only
    out, pos = [], 0
    for b in dec:
        t = b.get('target') or ''; a, z = pos, pos + len(t); pos = z
        lo, hi = max(a, i), min(z, i + len(pat))
        if lo < hi:
            if not b.get('isGhost'): return None, f"aquí sits in a LEGO tile {b.get('legoId')}"
            t = t[:lo - a] + t[hi - a:]
            if not t: continue
            b = {**b, 'target': t}
        out.append(b)
    if ''.join(b['target'] for b in out) != new: return None, 'retiled stream != new Spanish'
    return out, None
def align(dec, new, own):
    """Fallback for the plan's rewordings (and aquí inside a LEGO tile): keep each LEGO tile whose words still appear, in
    order, in the new Spanish; every other word becomes a ghost tile. HELD if the row's own LEGO tile is not found."""
    out, cur = [], 0
    def ghosts(gap):
        for w in re.findall(r'\s*\S+', gap): out.append({'known': '', 'legoId': None, 'target': w, 'isGhost': True})
    for b in dec:
        if b.get('isGhost'): continue
        w = (b.get('target') or '').strip()
        m = re.compile(r'(?<![\wáéíóúñü])' + re.escape(w) + r'(?![\wáéíóúñü])').search(new, cur)
        if not m: continue
        ghosts(new[cur:m.start()].rstrip()) if new[cur:m.start()].strip() else None
        lead = new[cur:m.start()]; lead = lead[len(lead.rstrip()):] if lead.strip() else lead
        out.append({**b, 'target': lead + w}); cur = m.end()
    if new[cur:]: ghosts(new[cur:])
    if ''.join(b['target'] for b in out) != new: return None, 'aligned stream != new Spanish'
    if not any(b.get('legoId') == own for b in out): return None, f'own LEGO tile {own} not found in the new Spanish'
    return out, None
for it in d['apply_update']:
    p = P[it['id']][2]
    s = {}
    if it['new_known'] != it['known']: s['known_text'] = it['new_known']
    if it['new_target'] != it['target']:
        s['target_text'] = it['new_target']
        if p.get('decomposition'):
            dec, why = retile(p['decomposition'], it['target'], it['new_target'])
            if why:
                dec, why2 = align(p['decomposition'], it['new_target'], it['id'][:8])
                if why2: held.append({'id': it['id'], 'why': why + '; ' + why2}); continue
                aligned.append({'id': it['id'], 'why': why, 'tiles': [(b['target'], b.get('legoId')) for b in dec]})
            s['decomposition'] = dec
    ops.append({'op': 'phrase.update', 'phrase_id': 'spa_for_zho:' + it['id'], 'set': s,
                'expect': {'known_text': it['known'], 'target_text': it['target'], 'phrase_role': it['role']}, '_cls': it['cls']})
for it in d['apply_delete']:
    ops.append({'op': 'phrase.delete', 'phrase_id': 'spa_for_zho:' + it['id'],
                'expect': {'known_text': it['known'], 'target_text': it['target'], 'phrase_role': it['role']},
                '_cls': 'DELETE', '_sibling': it.get('sibling')})
for i in range(0, len(ops), 25):
    json.dump(ops[i:i + 25], open(f'batches/b{i // 25 + 1:02d}.json', 'w'), ensure_ascii=False, indent=1)
lego = [{'op': 'lego.update', 'lego_id': it['id'], 'set': {'known_text': it['new_known']},
         'expect': {'known_text': it['known'], 'target_text': it['target'], 'is_new': it['is_new']}} for it in d['apply_lego']]
json.dump(lego, open('lego.json', 'w'), ensure_ascii=False, indent=1)
json.dump({'held': held, 'aligned': aligned}, open('tiles.json', 'w'), ensure_ascii=False, indent=1)
print(len(ops), 'ops in', (len(ops) + 24) // 25, 'batches;', len(lego), 'lego ops;', len(held), 'held for tiles')
for h in held: print('HELD', h)
for a in aligned: print('ALIGNED', a['id'], a['tiles'])
