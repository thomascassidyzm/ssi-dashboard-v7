#!/usr/bin/env python3
"""cs #201·AO — turn #954's plan families 1-4 into Popty /edit-batch ops, one file per batch, each op guarded by
`expect` (the plan's 13:14Z read, re-checked live by drift.py). argv: <plan.json> <live.json>.
Writes batch-q3.json, batch-q1.json, batch-q2q4.json and intros.json (the intro.rerecord list, rendered after rows).
Translations:
  component.delete  -> phrase.delete + ONE lego.update per LEGO with the entries left; none left (or the one left
                       equals the whole LEGO) -> type A, components null; else M with the entries left (the plan's rule).
  lego.update.known/target/is_new, lego.update -> lego.update (set) ; phrase.update(.known) -> phrase.update
  plan 'link target1/target2 (or all three) from <BUILD row>' -> audio.link ops from that row's clips, same batch.
  phrase.move       -> phrase.insert (new id under the new LEGO, same texts + clips) + phrase.delete of the old id.
  lego.insert       -> lego.insert (structural; the batch carries kai_go = Kai's '2. Yes', 3 Dec 00:24Z)."""
import json, re, sys
from load_live import load
plan = json.load(open(sys.argv[1])); S, L, P = load(sys.argv[2])
C = 'ita_for_zho'
strip = lambda x: str(x).strip('"')

def pexp(e): return {'known_text': e['known'], 'target_text': e['target'], 'phrase_role': e['role']}
def lexp(e): return {'known_text': e['known'], 'target_text': e['target'], 'is_new': e['is_new']}

batches = {'q3': [], 'q1': [], 'q2q4': []}
intros = []
links_from = re.compile(r'link (target1/target2|all three clips) from (S\d{4}L\d\dB\d\d)')

def emit(bname, fam, item, o, out):
    op = o['op']
    if op == 'intro.rerecord':
        intros.append({'family': fam, 'item': item, 'legoId': o['lego'], 'note': o.get('note'), 'draft': o['text']}); return
    if op == 'phrase.delete':
        out.append({'op': 'phrase.delete', 'phrase_id': f"{C}:{o['row']}", 'expect': pexp(o['expect']), '_item': item})
    elif op in ('phrase.update.known', 'phrase.update'):
        st = {'known_text': o['new_known']} if op == 'phrase.update.known' else o['set']
        out.append({'op': 'phrase.update', 'phrase_id': f"{C}:{o['row']}", 'set': st, 'expect': pexp(o['expect']), '_item': item})
    elif op.startswith('lego.update'):
        st = {'lego.update.known': lambda: {'known_text': o['new_known']}, 'lego.update.target': lambda: {'target_text': o['new_target']},
              'lego.update.is_new': lambda: o['set'], 'lego.update': lambda: o['set']}[op]()
        out.append({'op': 'lego.update', 'lego_id': o['lego'], 'set': st, 'expect': lexp(o['expect']), '_item': item})
        m = links_from.search(o.get('audio') or '')
        if m:
            src = P[m.group(2)][2]
            for slot in (['target1', 'target2'] if m.group(1).startswith('target') else ['known', 'target1', 'target2']):
                want = st.get('known_text' if slot == 'known' else 'target_text')
                if want is not None and src['known_text' if slot == 'known' else 'target_text'] != want:
                    continue   # e.g. S0203L01B01 'cosa faresti?' is a question take: the LEGO gets a fresh render instead
                out.append({'op': 'audio.link', 'target': 'lego', 'lego_id': o['lego'], 'slot': slot, 'audio_id': src[f'{slot}_audio_id'], '_item': item, '_from': m.group(2)})
    elif op == 'component.delete':
        out.append({'op': 'phrase.delete', 'phrase_id': f"{C}:{o['row']}", 'expect': pexp(o['expect']), '_item': item, '_comp': (o['lego'], o['expect'])})
    elif op == 'lego.insert':
        n, idx = int(o['lego'][1:5]), int(o['lego'][6:8])
        out.append({'op': 'lego.insert', 'row': {'seed_number': n, 'lego_index': idx, 'known_text': o['known'], 'target_text': o['target'],
                    'type': o['type'], 'is_new': o['is_new'], 'status': 'draft'}, '_item': item})
    elif op in ('phrase.move', 'phrase.insert'):
        lid = o.get('to') or o['lego']; n, idx = int(lid[1:5]), int(lid[6:8])
        pre = 'B' if o['role'] == 'build' else 'U'
        used = [x for x in [*P, *[q['row']['id'].split(':')[1] for q in out if q['op'] == 'phrase.insert']] if x.startswith(lid + pre)]
        nid = f"{lid}{pre}{len(used) + 1:02d}"
        row = {'id': f'{C}:{nid}', 'seed_number': n, 'lego_index': idx, 'phrase_role': o['role'], 'status': 'draft', 'introduce': True,
               'metadata': {'format': 'build_use', 'added_by': 'cs #201·AO (#954 plan ' + item + ')'}}
        if op == 'phrase.move':  # word_count (NOT NULL) = target length in characters, as the course's rows carry it
            s, l, p = P[o['row']]
            row.update(known_text=p['known_text'], target_text=p['target_text'], position=sum(q['op'] == 'phrase.insert' and q['row']['id'].startswith(f'{C}:{lid}') for q in out) + 1,
                       known_audio_id=p['known_audio_id'], target1_audio_id=p['target1_audio_id'], target2_audio_id=p['target2_audio_id'])
            out.append({'op': 'phrase.insert', 'row': row, '_item': item, '_moved_from': o['row']})
            out.append({'op': 'phrase.delete', 'phrase_id': f"{C}:{o['row']}", 'expect': pexp(o['expect']), '_item': item})
        else:
            row.update(known_text=o['known'], target_text=o['target'], position=sum(q['op'] == 'phrase.insert' and q['row']['id'].startswith(f'{C}:{lid}') for q in out) + 1)
            if 'seed 207' in (o.get('audio') or ''):
                s7 = S[207]; row.update(known_audio_id=s7['known_audio_id'], target1_audio_id=s7['target1_audio_id'], target2_audio_id=s7['target2_audio_id'])
            out.append({'op': 'phrase.insert', 'row': row, '_item': item})
    else:
        raise SystemExit(f'unhandled op {op} in {item}')

# HELD at apply (refused by the database, not forced): 1.l03 — after its merge S0203L01 'cosa faresti' keeps only the bare
# echo B01 'cosa faresti?' (U05 deleted), so the debut-practice guard (DEBUT_WITHOUT_PRACTICE) refuses it. Whole item held.
HELD_AT_APPLY = {'1.l03': 'DEBUT_WITHOUT_PRACTICE: S0203L01 would keep only its bare echo'}
for fam, bname in (('3', 'q3'), ('1', 'q1'), ('2', 'q2q4'), ('4', 'q2q4')):
    for it in plan['families'][fam]:
        if it['id'] in HELD_AT_APPLY: continue
        # an echo insert goes before the moved row, so the echo is B01 (L13 order: the LEGO alone first)
        for o in sorted(it['ops'], key=lambda o: 0 if o['op'] == 'phrase.insert' else 1 if o['op'] == 'phrase.move' else -1):
            emit(bname, fam, it['id'], o, batches[bname])

# component deletes -> one lego.update per LEGO, cumulative (unless the item already re-sets the LEGO's type/components)
for bname, ops in batches.items():
    comp = {}
    for q in ops:
        if '_comp' in q: comp.setdefault(q['_comp'][0], []).append(q['_comp'][1])
    for lid, gone in comp.items():
        if any(q['op'] == 'lego.update' and q.get('lego_id') == lid and 'components' in q['set'] for q in ops): continue
        l = L[lid][1]
        left = [c for c in l['components'] if not any(strip(c['known']) == g['known'] and strip(c['target']) == g['target'] for g in gone)]
        assert len(left) == len(l['components']) - len(gone), (lid, l['components'], gone)
        whole = lambda c: strip(c['known']) == l['known_text'] and strip(c['target']) == l['target_text']
        st = {'type': 'A', 'components': None} if not left or (len(left) == 1 and whole(left[0])) else {'components': left}
        ops.append({'op': 'lego.update', 'lego_id': lid, 'set': st, 'expect': {'known_text': l['known_text'], 'target_text': l['target_text'], 'type': l['type']},
                    '_item': ','.join(sorted({q['_item'] for q in ops if q.get('_comp', [None])[0] == lid})), '_components_before': l['components']})
    for q in ops: q.pop('_comp', None)
    # two lego.updates of one LEGO in one item share the 13:14Z expect: fold them into the first
    merged = []
    for q in ops:
        prev = next((m for m in merged if m['op'] == 'lego.update' and m.get('lego_id') == q.get('lego_id') and m['_item'] == q['_item']), None)
        if q['op'] == 'lego.update' and prev: prev['set'].update(q['set']); continue
        merged.append(q)
    ops[:] = merged
    for q in ops:
        if q['op'] == 'phrase.insert':
            r = q['row']; r['word_count'] = len(r['target_text'])
            # lego_count (NOT NULL): the moved row keeps its own; seed 207's sentence takes S0207L02U01's (same words); the echo is 1
            r['lego_count'] = P[q['_moved_from']][2]['lego_count'] if q.get('_moved_from') else (
                P['S0207L02U01'][2]['lego_count'] if r['target_text'].startswith('Hai fatto') else 1)
    json.dump(ops, open(f'batch-{bname}.json', 'w'), ensure_ascii=False, indent=1)
    print(bname, len(ops), dict(__import__('collections').Counter(q['op'] for q in ops)))
json.dump(intros, open('intros.json', 'w'), ensure_ascii=False, indent=1)
print('intros', len(intros))
