# cs #763·AS k7a: builds delete+insert batches for the K7 template baskets, seeds 557-611. Expects from the 7 Dec dump; dry run is the live read-back.
import json, csv, sys, kor
from rows import R
# Live read-back (dry runs 9 Dec): link 1 deleted these template rows already
GONE = {'S0582L03B03', 'S0599L03B03'}
# link 1 hand-fixed these template rows (natural, voiced) -> kept and counted, not deleted
LINK1_KEEP = {'S0584L01B03', 'S0597L06B03', 'S0601L02B03', 'S0603L01B02'}
# live text differs from the 7 Dec dump; delete with the live expect
LIVE = {'S0598L03B03': ('what he was doing', '그가 뭘 하고 있었는지에')}
rows = list(csv.reader(open('../755-kor-eb0b9048/k7-rows.tsv'), delimiter='\t'))[1:]
legos = open('legos.txt').read().split()
problems, batches, cur, summary = [], [], [], []
for lid in legos:
    s = kor.LEGOS[lid]['seed']; lt = kor.LEGOS[lid]['target']
    dels = [r[0] for r in rows if r[2] == lid and 'TEMPLATE' in r[6] and r[0] not in GONE | LINK1_KEEP]
    kept = [r for r in rows if r[2] == lid and ('TEMPLATE' not in r[6] or r[0] in LINK1_KEEP)]
    kb = sum(r[3] == 'build' for r in kept); ku = len(kept) - kb
    new = R.get(lid, [])
    nb = kb + sum(x[0] == 'B' for x in new); nu = ku + sum(x[0] == 'U' for x in new)
    if nb < 4 or nu < 5: problems.append(f'{lid} short {nb}/{nu}')
    ops = []
    for d in dels:
        p = kor.PH[d]; e = LIVE.get(d, (p['known'], p['target'])); ops.append({'op': 'phrase.delete', 'phrase_id': 'kor_for_eng:' + d, 'expect': {'known_text': e[0], 'target_text': e[1]}})
    existing = {k for k in kor.PH if k.startswith(lid)}
    maxpos = max([kor.PH[k]['pos'] or 0 for k in existing] or [0])
    ib = iu = 20; ids = []
    for i, (role, k, t) in enumerate(new):
        if lt not in t: problems.append(f'{lid} LEGO missing: {t}')
        bad = kor.untaught(t, s)
        if bad: problems.append(f'{lid} untaught {bad}: {t}')
        if role == 'B': ib += 1; pid = f'{lid}B{ib:02d}'
        else: iu += 1; pid = f'{lid}U{iu:02d}'
        assert pid not in kor.PH, pid
        ids.append(pid)
        ops.append({'op': 'phrase.insert', 'row': {'id': 'kor_for_eng:' + pid, 'seed_number': s, 'lego_index': kor.LEGOS[lid]['idx'], 'known_text': k, 'target_text': t, 'position': maxpos + 1 + i, 'word_count': len(t), 'lego_count': len(t.split()), 'phrase_role': 'build' if role == 'B' else 'use', 'metadata': {'job': 'cs #763·AS', 'why': 'K7 template basket rebuild, plan d/eb0b9048 (Kai YES 9 Dec 09:17Z)'}}})
    summary.append((lid, len(dels), kb, ku, sum(x[0]=='B' for x in new), sum(x[0]=='U' for x in new), nb, nu, ids))
    if len(cur) + len(ops) > 100: batches.append(cur); cur = []
    cur += ops
batches.append(cur)
print('\n'.join(problems) or 'no problems')
for i, b in enumerate(batches, 1): json.dump({'ops': b}, open(f'k{i}.json', 'w'), ensure_ascii=False, indent=0); print(f'k{i}.json', len(b))
with open('summary.tsv', 'w') as f:
    f.write('lego\tdeleted\tkept_B\tkept_U\tnew_B\tnew_U\ttotal_B\ttotal_U\tnew_ids\n')
    for x in summary: f.write('\t'.join(map(str, x[:8])) + '\t' + ' '.join(x[8]) + '\n')
