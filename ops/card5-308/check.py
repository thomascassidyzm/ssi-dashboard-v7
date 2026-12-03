#!/usr/bin/env python3
"""cs #308·AO — check plan.json against live seeds dumps (JSON files from GET :3470/api/production/<c>/seeds; no DB).
Per course: drift (every row the plan touches still has the text the plan expects), P1 (new/edited target tokens taught by
the row's seed, the plan's new LEGOs counted), P17 (row target contains its basket LEGO target), basket floors after the
plan (3 BUILD + 5 USE from seed 4; only baskets the plan touches), in-basket duplicates, and ZUT (a new/edited known text
that already exists elsewhere in the course with a different target). argv: <dump-dir> [<suffix, default before>]"""
import json, re, sys, collections
exec(open(__file__.replace('check.py', 'taught.py')).read().split("if __name__")[0])
D = sys.argv[1]; suf = sys.argv[2] if len(sys.argv) > 2 else 'before'
plan = json.load(open(__file__.replace('check.py', 'plan.json')))
norm = lambda t: re.sub(r"[¿?¡!.,;:]", '', (t or '').lower().replace('’', "'")).strip()
bad = 0
for c, P in plan['courses'].items():
    d = json.load(open(f"{D}/{c}.{suf}.json"))
    L, R = {}, {}
    for s in d['seeds']:
        for l in s['legos']:
            L[l['lego_id']] = l
            for p in l['basket_phrases']: R[p['id'].split(':')[1]] = p
    issues = []
    def drift(i, k, t):
        p = R.get(i)
        if not p: issues.append(f"DRIFT {i}: row missing live"); return
        if (p['known_text'], p['target_text']) != (k, t): issues.append(f"DRIFT {i}: live {p['known_text']!r} | {p['target_text']!r}")
    # virtual after-state: basket -> list of (id, role, known, target)
    B = collections.defaultdict(dict)
    for i, p in R.items(): B[i[:8]][i] = (p['phrase_role'], p['known_text'], p['target_text'])
    extra = collections.defaultdict(set)   # seed -> tokens the plan's new LEGOs add
    newL = {}
    for nl in P['new_legos']:
        lid = f"S{nl['seed']:04d}L{nl['idx']:02d}"
        if lid in L: issues.append(f"EXISTS {lid} already live")
        newL[lid] = nl
        for n in range(nl['seed'], 700): extra[n].update(toks(nl['target']))
        for r in nl['rows']:
            if r.get('replaces'): drift(r['replaces'], r['known'], r['target']); B[r['replaces'][:8]].pop(r['replaces'], None)
            B[lid][lid + r['id']] = (r['role'], r['known'], r['target'])
    for g in P['deletes']:
        for i in g['ids']:
            if i not in R: issues.append(f"DRIFT {i}: row missing live"); continue
            B[i[:8]].pop(i, None)
    for e in P['edits']:
        drift(e['id'], *e['from']); B[e['id'][:8]][e['id']] = (R.get(e['id'], {}).get('phrase_role'), *e['to'])
    for r in P['new_rows']:
        i = r['lego'] + r['id']
        if i in R: issues.append(f"EXISTS {i} already live")
        B[r['lego']][i] = (r['role'], r['known'], r['target'])
    written = [(lid + r['id'], lid, nl['seed'], r['known'], r['target']) for lid, nl in newL.items() for r in nl['rows'] if not r.get('clips_from')]
    written += [(e['id'], e['id'][:8], int(e['id'][1:5]), *e['to']) for e in P['edits']]
    written += [(r['lego'] + r['id'], r['lego'], int(r['lego'][1:5]), r['known'], r['target']) for r in P['new_rows']]
    cache = {}
    allrows = collections.defaultdict(set)
    for b, rows in B.items():
        for i, (role, k, t) in rows.items():
            if role != 'component': allrows[norm(k)].add(norm(t))
    for lid, nl in newL.items():
        for lid2, l in L.items():
            if norm(l['known_text']) == norm(nl['known']) and norm(l['target_text']) != norm(nl['target']): issues.append(f"ZUT-LEGO {lid} '{nl['known']}' also {lid2} -> {l['target_text']}")
    for i, lid, n, k, t in written:
        if n not in cache: cache[n] = taught(d, n) | extra[n]
        miss = [w for w in toks(t) if w not in cache[n]]
        if miss: issues.append(f"P1 {i}: untaught {miss} in {t!r}")
        lt = newL[lid]['target'] if lid in newL else L[lid]['target_text']
        if norm(lt) not in norm(t): issues.append(f"P17 {i}: {t!r} lacks LEGO {lt!r}")
        if len(allrows[norm(k)]) > 1: issues.append(f"ZUT {i}: '{k}' -> {sorted(allrows[norm(k)])}")
    touched = {x[:8] for g in P['deletes'] for x in g['ids']} | {r['replaces'][:8] for nl in P['new_legos'] for r in nl['rows'] if r.get('replaces')} | set(newL) | {r['lego'] for r in P['new_rows']}
    for b in sorted(touched):
        n = int(b[1:5]); rows = B[b]
        nb = sum(1 for v in rows.values() if v[0] == 'build'); nu = sum(1 for v in rows.values() if v[0] == 'use')
        isnew = newL.get(b) is not None or (L.get(b) or {}).get('is_new')
        if n >= 4 and isnew and (nb < 3 or nu < 5): issues.append(f"FLOOR {b}: B{nb} U{nu} after the plan")
        tg = collections.Counter(norm(v[2]) for v in rows.values() if v[0] != 'component')
        for t, k in tg.items():
            if k > 1: issues.append(f"DUP {b}: {t!r} x{k}")
    print(f"== {c}: {len(written)} rows written, {len(issues)} issues")
    for x in issues: print('  ', x)
    bad += len(issues)
print('TOTAL issues', bad)
