# cs #444 (1 Dec 2026): Auke's 1 Dec fix 1 on fry_for_eng — "eltsenien oars" -> "eltsenien", English
# "everyone else" -> "everyone", on every row that carries it (41: seed 16, LEGO S0016L04 + its component, 38 phrases).
# This REVERSES cs #180·AL's 24 Nov "oars" family (event 33f3a5ba, auke-24nov-oars-undo.json) on the Frisian side and
# changes the English with it, which #180 never did.
#
# Audio: the Frisian takes these rows held BEFORE #180 say exactly the new words (#180's undo ops carry their ids, and
# every pre-#180 target_text equals the new text — checked below, refused otherwise). So each row's target1 slot is
# re-linked to that take in the same transaction (audio.link checks words AND cast voice; a refusal aborts the batch).
# The English known side changes, so its slot empties; auke-1dec-render.cjs voices it through /api/audio/render.
# LEGO S0016L04's intro says "with everyone else": its presentation slot empties and is re-rendered (O13).
#
#   python3 ops/fry-build/auke-1dec-eltsenien.py [--only 16] [--apply]
import importlib.util, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('lib', os.path.join(HERE, 'auke-1dec-lib.py')); lib = importlib.util.module_from_spec(_s); _s.loader.exec_module(lib)

n = lambda s: (s or '').lower().strip().rstrip('.?!')
undo = json.load(open(os.path.join(HERE, 'auke-24nov-oars-undo.json')))['undo_ops']
pre = {}
for o in undo:
    k = o.get('phrase_id') or o.get('seed_number')
    pre['LEGO:S0016L04' if k is None else ('SEED16' if k == 16 else k.split(':')[-1])] = o['set']

L = lib.live()
only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
apply = '--apply' in sys.argv
rows, ops = [], []
for key, lv in sorted(L.items()):
    if 'eltsenien oars' not in lv['t']: continue
    if only == 'rest' and lv['seed'] == 16: continue
    if only and only != 'rest' and lv['seed'] != int(only): continue
    if 'everyone else' not in lv['k']: sys.exit(f'{key}: eltsenien oars without "everyone else": {lv["k"]!r}')
    nk, nt = lv['k'].replace('everyone else', 'everyone'), lv['t'].replace('eltsenien oars', 'eltsenien')
    p = pre.get(key)
    if not p: sys.exit(f'{key}: not in #180 oars undo — not planned on')
    if n(p['target_text']) != n(nt): sys.exit(f'{key}: pre-#180 text {p["target_text"]!r} is not the new text {nt!r}')
    set_ = {'known_text': nk, 'target_text': nt}
    if key == 'LEGO:S0016L04':
        set_['components'] = [{'known': 'with', 'target': 'mei'}, {'known': 'everyone', 'target': 'eltsenien'}]
    ops.append(lib.update_op(lv, set_, {'known_text': lv['k'], 'target_text': lv['t']}))
    old_take = p.get('target1_audio_id')
    if old_take: ops.append(lib.link_op(lv, 'target1', old_take))
    rows.append({'key': key, 'fix': 1, 'old': [lv['k'], lv['t']], 'new': [nk, nt], 'target1_before': lv['ta'],
                 'target1_after': old_take, 'known_before': lv['ka'], 'presentation_before': lv['pa']})
print(f'{len(rows)} rows, {len(ops)} ops, apply={apply}')
if len(ops) > 100: sys.exit('over 100 ops: split with --only')
out = lib.post(ops, apply)
if not out.get('ok'): sys.exit(json.dumps(out, ensure_ascii=False)[:3000])
print('ok', out.get('applied'), out.get('event_id'), sum(1 for r in out['results'] if r.get('changed')), 'changed')
for r in out["results"]:
    if r["op"]=="audio.link" or "--verbose" in sys.argv: print(r["op"], r["key"].get("id"), r.get("changed"), (r.get("before") or {}).get("target1_audio_id"), (r.get("after") or {}).get("target1_audio_id"), r.get("note") or r.get("skipped") or "")
if apply:
    tag = f'-{only}' if only else ''
    json.dump({'fix': 1, 'event_id': out.get('event_id'), 'undo_file_on_popty': out.get('undo_file'),
               'how_to_undo': 'POST /api/production/fry_for_eng/edit-batch {"ops": <undo_ops>, "apply": true}',
               'rows': rows, 'undo_ops': out.get('undo_ops')},
              open(os.path.join(HERE, f'auke-1dec-eltsenien{tag}-undo.json'), 'w'), ensure_ascii=False, indent=1)
    L2 = lib.live()
    bad = [r['key'] for r in rows if [L2[r['key']]['k'], L2[r['key']]['t']] != r['new'] or L2[r['key']]['ta'] != r['target1_after']]
    print('read-back mismatches:', bad)
