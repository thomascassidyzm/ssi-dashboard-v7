# cs #307·AQ (7 Dec 2026): Auke's 7 Dec "meigean" fix on fry_for_eng — "mei X gean" (also = to date someone) ->
# "mei X meigean" (to go along). Kai approved 7 Dec. English and English audio unchanged on these six rows.
# Line 1 (S0025L03U03, "... mei elkenien nei de stêd gean") is HELD, not in this file: "stêd" is untaught until
# seed 302 (P1), and Auke's English "into town ... tonight" breaks the controlled known side (nei de stêd = "to the
# city" S0507L01; tonight = jûn S0031L02, this evening = fan 'e jûn S0018L04).
# The edit door's text-change trigger empties each row's target slots (words changed); clips are not deleted, and the
# booth's re-record queue picks the line up for Auke. POPTY HTTP ONLY via auke-1dec-lib.py.
#   python3 ops/fry-build/auke-7dec-meigean.py [--apply] [--seeds-file <saved /seeds json>]
import importlib.util, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('lib', os.path.join(HERE, 'auke-1dec-lib.py')); lib = importlib.util.module_from_spec(_s); _s.loader.exec_module(lib)
lib.HDR['x-agent-id'] = 'kai-307-fry-meigean'
FIX = {
 'S0668L01U05': ("ik haw heard, dat jim allegearre mei har gean kinne", "ik haw heard, dat jim allegearre mei har meigean kinne"),
 'S0034L01U02': ("ik moat gean en hy wol net mei my gean", "ik moat gean en hy wol net mei my meigean"),
 'S0639L02U05': ("ik wol mei jo gean, menear", "ik wol mei jo meigean, menear"),
 'S0665L01U02': ("wolle jim allegearre mei my gean?", "wolle jim allegearre mei my meigean?"),
 'S0650L01U02': ("wolle jo mei my gean, mefrou?", "wolle jo mei my meigean, mefrou?"),
 'S0656L01B03': ("mei jim allegearre gean", "mei jim allegearre meigean"),
}
apply = '--apply' in sys.argv
L = lib.live()
ops, rows, held = [], [], []
for key, (old, new) in FIX.items():
    lv = L.get(key)
    if not lv or lv['t'] != old: held.append({'key': key, 'live': lv and lv['t'], 'expected': old}); continue
    ops.append(lib.update_op(lv, {'target_text': new}, {'target_text': old}))
    rows.append({'key': key, 'id': lv['ref'], 'seed': lv['seed'], 'known': lv['k'], 'old': old, 'new': new, 'target1_before': lv['ta'], 'known_audio': lv['ka']})
print(f'{len(rows)} rows, held {held}, apply={apply}')
if held: sys.exit('live differs from quoted text: HOLD')
out = lib.post(ops, apply)
if not out.get('ok'): sys.exit(json.dumps(out, ensure_ascii=False)[:3000])
print('ok', out.get('applied'), out.get('event_id'), sum(1 for r in out['results'] if r.get('changed')), 'changed')
for r in out['results']: print(r['op'], r['key'], r.get('changed'), (r.get('after') or {}).get('target1_audio_id'), r.get('note') or r.get('skipped') or '')
if apply:
    json.dump({'event_id': out.get('event_id'), 'undo_file_on_popty': out.get('undo_file'), 'rows': rows, 'undo_ops': out.get('undo_ops')},
              open(os.path.join(HERE, 'auke-7dec-meigean-undo.json'), 'w'), ensure_ascii=False, indent=1)
    L2 = lib.live()
    for r in rows: r['after'] = {'t': L2[r['key']]['t'], 'ta': L2[r['key']]['ta'], 'ka': L2[r['key']]['ka']}
    print('read-back:', json.dumps([[r['key'], r['after']] for r in rows], ensure_ascii=False))
    print('mismatch:', [r['key'] for r in rows if r['after']['t'] != r['new'] or r['after']['ka'] != r['known_audio']])
