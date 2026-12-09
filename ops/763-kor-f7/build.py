# cs #763·AS f7: build edit-batch files from rows.py (deletes with expect, then hand-written inserts), whole baskets per batch, <=100 ops.
import json, kor, rows
batches, cur, ids = [], [], []
for lid, (d, new) in rows.R.items():
    l = kor.LEGOS[lid]; s = l['seed']; li = int(lid[6:8]); ops = []
    for x in d.split():
        p = kor.PH[lid + x]
        ops.append({'op': 'phrase.delete', 'phrase_id': 'kor_for_eng:' + lid + x, 'expect': {'known_text': p['known'], 'target_text': p['target']}})
    nb = nu = 0
    for r, k, t in new:
        if r == 'B': nb += 1; pid = f'{lid}B{20+nb:02d}'
        else: nu += 1; pid = f'{lid}U{20+nu:02d}'
        assert pid not in kor.PH
        ids.append((pid, s, r, k, t))
        ops.append({'op': 'phrase.insert', 'row': {'id': 'kor_for_eng:' + pid, 'seed_number': s, 'lego_index': li, 'known_text': k, 'target_text': t, 'position': 920 + nb + nu, 'word_count': len(t), 'lego_count': len(t.split()), 'phrase_role': 'build' if r == 'B' else 'use', 'metadata': {'job': 'cs #763·AS', 'why': 'K7a template basket rebuild, plan d/eb0b9048 family 7'}}})
    if len(cur) + len(ops) > 100: batches.append(cur); cur = []
    cur += ops
batches.append(cur)
for i, b in enumerate(batches, 1): json.dump({'ops': b}, open(f'f7-b{i}.json', 'w'), ensure_ascii=False, indent=0); print(i, len(b))
open('new-ids.tsv', 'w').write('phrase_id\tseed\trole\tknown\ttarget\n' + ''.join('\t'.join(map(str, r)) + '\n' for r in ids))
print(len(ids), 'new')
