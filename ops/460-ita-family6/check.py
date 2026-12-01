# ops/460-ita-family6/check.py <seeds.json> — checks every plan row against a Popty seeds read (no database):
# live text still = FROM; P1 both sides at the destination LEGO; contains the LEGO (word multiset, K49); ZUT against the
# whole course (one known -> one target); no one-word twin (token distance <= 1) of a sibling in the destination basket.
import sys, collections
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import Course, norm
from plan import P

C = Course(sys.argv[1])
zut = collections.defaultdict(set)
for sid, (s, l, p) in C.ph.items():
    zut[' '.join(norm(p['known_text']))].add(' '.join(norm(p['target_text'])))
for lid, (s, l) in C.legos.items():
    zut[' '.join(norm(l['known_text']))].add(' '.join(norm(l['target_text'])))

def dist(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (x != y))
    return d[-1]

def contains(text, lego):
    have = collections.Counter(norm(text))
    return all(have[w] >= n for w, n in collections.Counter(norm(lego)).items())

ok = True
for pid, act, new, frm, early, note in P:
    x = C.ph.get(pid)
    if not x: print(f'{pid}: GONE'); ok = False; continue
    s, l, p = x
    out = []
    if (p['known_text'], p['target_text']) != frm: out.append(f'DRIFT live="{p["known_text"]} | {p["target_text"]}"')
    if act in ('none', 'defer', 'fixed455'):
        print(f'{pid} {act}: {" ; ".join(out) or "ok"}'); continue
    to = new if act == 'move' else l['lego_id']
    kt = frm if act == 'move' else new
    sl, tl = C.legos[to]
    ut = [w for w, f in C.untaught(kt[1], to)]
    uk = [w for w, f in C.untaught(kt[0], to, 'known')]
    if ut: out.append(f'P1 target {ut}')
    if uk: out.append(f'(known not-yet {uk})')
    if not contains(kt[1], tl['target_text']): out.append(f'NO LEGO target "{tl["target_text"]}"')
    if not contains(kt[0], tl['known_text']): out.append(f'(known lacks LEGO "{tl["known_text"]}")')
    k = ' '.join(norm(kt[0])); t = ' '.join(norm(kt[1]))
    others = zut.get(k, set()) - {t} - ({' '.join(norm(frm[1]))} if act == 'reword' else set())
    if others: out.append(f'ZUT {sorted(others)}')
    for q in C.basket(to):
        if q['id'] == p['id']: continue
        dt = dist(norm(q['target_text']), norm(kt[1]))
        if dt <= 1: out.append(('(BUILD grows ' if p['phrase_role'] == 'build' else '') + f'TWIN{dt} {q["id"].split(":")[-1]} "{q["target_text"]}"')
    if act == 'move' and tl['lego_index'] != sl['legos'][-1]['lego_index'] and t == ' '.join(norm(sl['target_text'])):
        out.append('SEED SENTENCE not under last LEGO')
    if any(not o.startswith('(') for o in out): ok = False
    print(f'{pid} {act}->{to}: {" ; ".join(out) or "ok"}')
print('ALL OK' if ok else 'PROBLEMS')

if '--export' in sys.argv:
    import json, os
    out = [{'id': i, 'action': a, 'to': n if a == 'move' else None, 'new': list(n) if a == 'reword' else None,
            'from': list(f), 'early': e, 'note': no} for i, a, n, f, e, no in P]
    json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plan.json'), 'w'), ensure_ascii=False, indent=1)
    print('wrote plan.json')
