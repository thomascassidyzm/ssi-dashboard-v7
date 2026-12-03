# cs #336 (3 Dec 2026, Kai 12:43Z): ONE Frisian word for "everyone" across fry_for_eng.
# Live count 3 Dec (GET /seeds): elkenien on 80 rows (seeds 424-661), eltsenien on 41 (seeds 16-237, the rows #444
# restored). Kai: change the form we have least of; Auke (1 Dec) says the two are interchangeable and re-records.
# So eltsenien -> elkenien, Frisian side only; English untouched; elk/elts/eltse/elke untouched (whole-word match).
#
# Audio: every row KEEPS its current clips — the update's own `set` carries the row's existing audio ids, which stops
# the text-change trigger emptying the slot (the #444 commas route, dry-run proven 1 Dec). The old take says
# "eltsenien" until Auke re-reads; the booth decides "recorded" by (text, voice), so each new wording with no take
# of its own lands on his re-record list by itself. `expect` pins text AND ids, so a drifted row is refused.
#
# POPTY HTTP ONLY via auke-1dec-lib.py (GET /seeds, POST /edit-batch). No database access of any kind.
#   python3 ops/fry-build/everyone-336-apply.py [--apply]
import importlib.util, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
_s = importlib.util.spec_from_file_location('lib', os.path.join(HERE, 'auke-1dec-lib.py')); lib = importlib.util.module_from_spec(_s); _s.loader.exec_module(lib)
lib.HDR['x-agent-id'] = 'kai-336-fry-everyone'

OLD, NEW = re.compile(r'\b([Ee])ltsenien\b'), lambda m: m.group(1) + 'lkenien'
apply = '--apply' in sys.argv
L = lib.live()
rows, ops = [], []
for key, lv in sorted(L.items(), key=lambda kv: (kv[1]['seed'], kv[0])):
    comps = lv.get('comps') or []
    if not OLD.search(lv['t'] or '') and not any(OLD.search(c.get('target') or '') for c in comps): continue
    nt = OLD.sub(NEW, lv['t'])
    set_, expect = {'target_text': nt}, {'target_text': lv['t']}
    for col, v in (('target1_audio_id', lv['ta']), ('presentation_audio_id', lv['pa'] if lv['kind'] == 'lego' else None)):
        if v: set_[col] = v; expect[col] = v
    if lv['kind'] == 'lego' and comps:
        set_['components'] = [dict(c, target=OLD.sub(NEW, c.get('target') or '')) for c in comps]
    ops.append({'op': f"{lv['kind']}.update", **lib.key_of(lv), 'set': set_, 'expect': expect})
    rows.append({'key': key, 'kind': lv['kind'], 'seed': lv['seed'], 'old': lv['t'], 'new': nt, 'known': lv['k'],
                 'target1_before': lv['ta'], 'presentation_before': lv['pa'], 'known_audio_before': lv['ka']})
print(f'{len(rows)} rows, {len(ops)} ops, apply={apply}')
if len(ops) > 100: sys.exit('over 100 ops: use the changeset tool')
out = lib.post(ops, apply)
tag = 'result' if apply else 'dryrun'
json.dump({'rows': rows, 'out': out}, open(os.path.join(HERE, f'everyone-336-{tag}.json'), 'w'), ensure_ascii=False, indent=1)
if not out.get('ok'): sys.exit(json.dumps(out, ensure_ascii=False)[:3000])
print('ok', out.get('applied'), out.get('event_id'), sum(1 for r in out['results'] if r.get('changed')), 'changed')
if apply:
    json.dump({'job': 'cs #336', 'event_id': out.get('event_id'), 'undo_file_on_popty': out.get('undo_file'),
               'how_to_undo': 'POST /api/production/fry_for_eng/edit-batch {"ops": <undo_ops>, "apply": true}',
               'rows': rows, 'undo_ops': out.get('undo_ops')},
              open(os.path.join(HERE, 'everyone-336-undo.json'), 'w'), ensure_ascii=False, indent=1)
    L2 = lib.live()
    rb = []
    for r in rows:
        l2 = L2[r['key']]
        rb.append({**{k: r[k] for k in ('key', 'seed', 'old', 'new')}, 'text_ok': l2['t'] == r['new'] and l2['k'] == r['known'],
                   'target1_after': l2['ta'], 'target1_kept': l2['ta'] == r['target1_before'],
                   'presentation_kept': l2['pa'] == r['presentation_before'], 'known_audio_kept': l2['ka'] == r['known_audio_before'],
                   'components': l2.get('comps') if r['kind'] == 'lego' else None})
    json.dump(rb, open(os.path.join(HERE, 'everyone-336-readback.json'), 'w'), ensure_ascii=False, indent=1)
    print('read-back text bad:', [r['key'] for r in rb if not r['text_ok']])
    print('read-back target1 changed:', [(r['key'], r['target1_after']) for r in rb if not r['target1_kept']])
    print('presentation/known changed:', [r['key'] for r in rb if not (r['presentation_kept'] and r['known_audio_kept'])])
