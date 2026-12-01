# cs #444 (1 Dec 2026): turn auke-1dec-commas-plan.json into an ssi-changeset/1 file for
# tools/changeset/apply-changeset.cjs (night window, 25 ops per transaction, drift set aside, undo per batch).
#
# ONE op per row, and it carries the row's OWN clip ids in the same set as the new text: a comma is not spoken, so the
# clip already says these words, and setting the ids in the same update keeps the text-change trigger from emptying the
# slot (dry-run proof 1 Dec: S0172L01U01 + LEGO S0015L02 kept target1 and presentation). No re-record, 0 characters,
# and nothing reaches Auke's booth (the booth compares spoken words, which ignore commas — recordist-queue
# legoClipSaysText / take-selection wordKeys). `expect` pins text AND clip ids, so a row that drifted is set aside.
#
#   python3 ops/fry-build/auke-1dec-commas-changeset.py   (after auke-1dec-commas-build.py against live)
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
import importlib.util
_s = importlib.util.spec_from_file_location('lib', os.path.join(HERE, 'auke-1dec-lib.py')); lib = importlib.util.module_from_spec(_s); _s.loader.exec_module(lib)

L = lib.live()
plan = json.load(open(os.path.join(HERE, 'auke-1dec-commas-plan.json')))['rows']
ops = []
for r in plan:
    lv = L[r['key']]
    if lv['t'] != r['old']: raise SystemExit(f"{r['key']}: live text moved since the plan: {lv['t']!r}")
    set_, expect = {'target_text': r['new']}, {'target_text': r['old']}
    for col, v in (('target1_audio_id', lv['ta']), ('presentation_audio_id', lv['pa'] if lv['kind'] == 'lego' else None)):
        if v: set_[col] = v; expect[col] = v
    ops.append({'op': f"{lv['kind']}.update", **lib.key_of(lv), 'set': set_, 'expect': expect})
head = {'format': 'ssi-changeset/1', 'id': 'fry_for_eng-auke-1dec-commas', 'course': 'fry_for_eng', 'job': 'cs #444',
        'why': "Auke 1 Dec: comma before sadat/om't/as/wylst/dat opening a clause, and after an opening sub-clause. Text only; each row keeps its own clip.",
        'computed_from': 'live rows via GET /api/production/fry_for_eng/seeds, 1 Dec 2026', 'ops': len(ops)}
out = os.path.join(HERE, 'auke-1dec-commas.changeset.jsonl')
open(out, 'w').write('\n'.join([json.dumps(head, ensure_ascii=False)] + [json.dumps(o, ensure_ascii=False) for o in ops]) + '\n')
print(out, len(ops), 'ops')
