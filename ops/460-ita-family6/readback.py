# ops/460-ita-family6/readback.py <seeds.json> — after-state of every moved/reworded row: found under the planned LEGO
# with the planned texts, no untaught word (P1, both sides), every slot linked. Writes readback.json (doc + listening input).
import sys, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import Course
C = Course(sys.argv[1]); P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plan.json')))
out, bad = [], 0
for r in P:
    if r['action'] not in ('move', 'reword'): continue
    k, t = (r['from'] if r['action'] == 'move' else r['new'])
    lego = r['to'] if r['action'] == 'move' else r['id'][:8]
    hit = [(sid, p) for sid, (s, l, p) in C.ph.items() if l['lego_id'] == lego and p['known_text'] == k and p['target_text'] == t]
    if not hit: print('MISSING', r['id']); bad += 1; continue
    sid, p = hit[0]
    old_left = r['action'] == 'move' and r['id'] in C.ph
    ut = C.untaught(t, lego)
    slots = {s: p[f'{s}_audio_id'] for s in ('known', 'target1', 'target2')}
    silent = [s for s, v in slots.items() if not v]
    flag = ('UNTAUGHT %s ' % ut if ut else '') + ('SILENT %s ' % silent if silent else '') + ('OLD ROW STILL THERE ' if old_left else '')
    if flag: bad += 1
    print(r['id'], '->', sid, flag or 'ok')
    out.append({'id': r['id'], 'now': sid, 'action': r['action'], 'lego': lego, 'known': k, 'target': t, 'from': r['from'], 'clips': slots})
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'readback.json'), 'w'), ensure_ascii=False, indent=1)
print(len(out), 'rows read back,', bad, 'problems')
