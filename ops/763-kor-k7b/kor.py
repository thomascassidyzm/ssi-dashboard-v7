# cs #755·AS: offline index over the 7 Dec copy dump (read-only file, no DB). Used by build-batch.py and by hand to read baskets.
import json, os, sys
D = os.path.expanduser('~/ssi-evidence/ssi-dashboard-v7/ops/nightly-course-scan/ssi_copy_20261207t033000z')
dump = json.load(open(f'{D}/kor_for_eng.dump.json'))
hits = json.load(open(f'{D}/kor_for_eng.hits.json'))['hits']
SEEDS = {s['n']: s for s in dump['seeds']}
LEGOS, PH = {}, {}
for s in dump['seeds']:
    for l in s['legos']:
        l['seed'] = s['n']; LEGOS[l['id']] = l
        for p in l['phrases']:
            p['lego'] = l['id']; PH[p['id'].replace('kor_for_eng:', '')] = p
def basket(lid):
    l = LEGOS[lid]; print(f"{lid} new={l['is_new']} {l['known']!r} = {l['target']}")
    for p in l['phrases']: print(f"  {p['id'].replace('kor_for_eng:','')[:36]:36} {p['type']:10} {p['known']!r} = {p['target']}  ka={bool(p.get('ka'))} t1={bool(p.get('t1'))} t2={bool(p.get('t2'))}")
if __name__ == '__main__':
    for a in sys.argv[1:]:
        if a.isdigit():
            s = SEEDS[int(a)]; print(f"SEED {a} [{s['status']}] {s['known']!r} = {s['target']}"); [basket(l['id']) for l in s['legos']]
        else: basket(a)

import re as _re
def toks(t): return [w for w in _re.sub(r'[?.,!？“”"\'…]', ' ', t or '').split() if w]
FIRST = {}
for _l in sorted(LEGOS.values(), key=lambda l: (l['seed'], l['idx'])):
    for _w in toks(_l['target']): FIRST.setdefault(_w, _l['seed'])
for _s in dump['seeds']:
    for _w in toks(_s['target']): FIRST[_w] = min(FIRST.get(_w, 10**6), _s['n'])
def untaught(text, seed): return [w for w in toks(text) if not FIRST.get(w, 10**6) <= seed]
