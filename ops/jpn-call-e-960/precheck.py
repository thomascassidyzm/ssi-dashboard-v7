# jpn_for_eng call E (cs #960): pre-check the #300 thin+refill plan against LIVE (GET :3470/api/production/jpn_for_eng/seeds)
# usage: python3 precheck.py <live-seeds.json>  -> checked.csv, summary printed. Reads only; writes no DB.
import csv, json, sys, re, collections, os
sys.path.insert(0, os.path.dirname(__file__))
D = os.path.dirname(os.path.abspath(__file__))
live = json.load(open(sys.argv[1]))['seeds']
sys.argv = [sys.argv[0], sys.argv[1]]
import importlib.util
spec = importlib.util.spec_from_file_location('tile', os.path.join(D, 'src-tile.py')); tile = importlib.util.module_from_spec(spec)
_argv = sys.argv; spec.loader.exec_module(tile)

legos, rows, known_map = {}, {}, collections.defaultdict(set)
for s in live:
    for l in s['legos']:
        legos[l['lego_id']] = l
        for p in l.get('basket_phrases') or []:
            rows[p['id'].split(':', 1)[1]] = p
            known_map[p['known_text'].strip().lower()].add(p['target_text'].strip())
plan = list(csv.DictReader(open(os.path.join(D, 'src-plan.csv'))))
dels = {x['row_id'] for x in plan if x['action'] == 'delete'}
PUNCT = re.compile(r'[。？?！!、,.\s]')
n = lambda t: PUNCT.sub('', t or '')
out = []
added = collections.defaultdict(list)
for x in plan:
    a, lid = x['action'], x['lego_id']
    L = legos.get(lid)
    st, why = 'OK', ''
    if not L or f"{L['known_text']} = {L['target_text']}" != x['lego']:
        st, why = 'HOLD', f"LEGO drift: live {'missing' if not L else L['known_text'] + ' = ' + L['target_text']}"
    elif a in ('delete', 'keep'):
        r = rows.get(x['row_id'])
        if not r: st, why = ('GONE', 'row already absent live')
        elif r['known_text'] != x['old_known'] or r['target_text'] != x['old_target']: st, why = 'HOLD', f"row drift: live {r['known_text']} = {r['target_text']}"
        elif a == 'delete' and (r.get('hand_edited_by') or r.get('hand_edit_held')): st, why = 'HOLD', 'hand-edited row, kept'
    else:
        k, t = x['new_known'].strip(), x['new_target'].strip()
        basket = [p for p in (L.get('basket_phrases') or []) if p['id'].split(':', 1)[1] not in dels]
        if n(L['target_text']) not in n(t): st, why = 'HOLD', 'LEGO target not contained'
        elif any(n(p['target_text']) == n(t) or p['known_text'].strip().lower() == k.lower() for p in basket) or any(n(t) == n(b[1]) or k.lower() == b[0].lower() for b in added[lid]):
            st, why = 'DROP', 'duplicate of a row in the basket'
        elif known_map.get(k.lower()) and n(t) not in {n(v) for v in known_map[k.lower()]}:
            st, why = 'HOLD', f"ZUT: course already says {k!r} = {sorted(known_map[k.lower()])[0]}"
        elif re.search(r'[にをがはでと]$', n(t)) and not re.search(r'(のに|こと|まで)$', n(t)) and not n(t).endswith(n(L['target_text'])) and not re.match(r'(at|on|in|with|to|from|by) ', k):
            st, why = 'HOLD', 'target ends on a bare particle'
        else:
            ok, _ = tile.tiles(t, L['seed_number'], L['lego_index'])
            if not ok and not x['k57']: st, why = 'HOLD', 'does not tile from taught chunks'
            elif len(basket) + len(added[lid]) >= 10: st, why = 'DROP', 'overfill past 10'
        if st == 'OK': added[lid].append((k, t))
    out.append({**x, 'status': st, 'why': why})
with open(os.path.join(D, 'checked.csv'), 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
c = collections.Counter((x['action'], x['status']) for x in out); print(sorted(c.items()))
for x in out:
    if x['status'] not in ('OK',) and x['action'] != 'keep': print(x['action'], x['status'], x['lego_id'], x['row_id'], x['new_known'] or x['old_known'], '=', x['new_target'] or x['old_target'], '|', x['why'])
