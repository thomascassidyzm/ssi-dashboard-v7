#!/usr/bin/env python3
"""cs #308·AO — audio.link edit-batch body (apply) from links-<course>.json (existing clips) or, with 'renders', from
renders-<course>-real.jsonl (fresh/library clip ids per slot). Refused/failed slots are skipped and printed. PURE.
argv: <course> links|renders"""
import json, sys
c, mode = sys.argv[1], sys.argv[2]; ops = []; skipped = []
def op(lego, pid, slot, aid):
    o = {'op': 'audio.link', 'slot': slot, 'audio_id': aid}
    o.update({'target': 'lego', 'lego_id': lego} if lego else {'target': 'phrase', 'phrase_id': pid}); return o
if mode == 'links':
    for l in json.load(open(f'links-{c}.json')):
        for s in ('known', 'target1', 'target2', 'presentation'):
            if l.get(s): ops.append(op(l.get('lego_id'), l.get('phrase_id'), s, l[s]))
else:
    gone = {i for g in json.load(open('plan.json'))['courses'][c]['deletes'] for i in g['ids']}
    last = {}
    for r in map(json.loads, open(f'renders-{c}-real.jsonl')):   # a later line for the same slot (a re-texted row) wins
        last[(r['key'], r['role'])] = r
    for r in last.values():
        if r['key'] in gone: skipped.append((r['key'], r['role'], 'row deleted')); continue
        res = r['res'] if isinstance(r['res'], dict) else {}
        if r['rc'] != 0 or not res.get('ok') or not res.get('audioId'): skipped.append((r['key'], r['role'], res.get('code') or str(r['res'])[:80])); continue
        ops.append(op(r['key'] if r['target'] == 'lego' else None, None if r['target'] == 'lego' else f"{c}:{r['key']}", r['role'], res['audioId']))
json.dump({'ops': ops, 'apply': True, 'reason': f'cs #308·AO card 5: link clips ({mode}) for {c}'}, open(f'link-{mode}-{c}.apply.json', 'w'), ensure_ascii=False, indent=1)
print(c, mode, 'ops', len(ops), 'skipped', skipped)
