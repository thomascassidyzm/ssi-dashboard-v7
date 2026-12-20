# jpn call E (cs #968): build ins-NN.json from checked.csv + render-results.jsonl, re-checked against LIVE
# usage: python3 build-ins.py <live-seeds.json>  (GET :3470/api/production/jpn_for_eng/seeds). Reads only; writes no DB.
import csv, json, sys, re, os, collections
D = os.path.dirname(os.path.abspath(__file__))
live = json.load(open(sys.argv[1]))['seeds']
legos, ids, known_map = {}, collections.defaultdict(set), collections.defaultdict(set)
P = re.compile(r'[。？?！!、,.\s]'); n = lambda t: P.sub('', t or '')
for s in live:
    for l in s['legos']:
        legos[l['lego_id']] = l
        for p in l.get('basket_phrases') or []:
            ids[l['lego_id']].add(p['id'].split(':', 1)[1]); known_map[p['known_text'].strip().lower()].add(n(p['target_text']))
for f in sorted(os.listdir(os.path.join(D, 'batches'))):
    if f.startswith('del-'):
        for o in json.load(open(os.path.join(D, 'batches', f)))['ops']: lid = o['phrase_id'].split(':')[1]; ids[lid[:8]].add(lid)  # never reuse a deleted id
res = {}
for line in open(os.path.join(D, 'render-results.jsonl')):
    r = json.loads(line)
    if r['ok'] and r.get('audio_id'): res[r['key']] = r['audio_id']
plan = [x for x in csv.DictReader(open(os.path.join(D, 'checked.csv'))) if x['action'] == 'add' and x['status'] == 'OK']
ops, held = [], []
for i, x in enumerate(plan):
    lid, k, t = x['lego_id'], x['new_known'].strip(), x['new_target'].strip(); L = legos.get(lid); key = f'{lid}#{i}'
    a = [res.get(f'{key}:{r}') for r in ('known', 'target1', 'target2')]
    why = None
    if not all(a): why = 'not fully voiced'
    elif not L or f"{L['known_text']} = {L['target_text']}" != x['lego']: why = 'LEGO drift since plan'
    else:
        b = L.get('basket_phrases') or []
        if any(n(p['target_text']) == n(t) or p['known_text'].strip().lower() == k.lower() for p in b): why = 'already in basket live'
        elif len(b) >= 10: why = 'basket already 10 live'
        elif known_map.get(k.lower()) and n(t) not in known_map[k.lower()]: why = 'ZUT clash live'
    if why: held.append((key, k, t, why)); continue
    role = 'build' if x['row_id'] == 'new-b' else 'use'; pre = 'B' if role == 'build' else 'U'
    nums = [int(m.group(1)) for s_ in ids[lid] for m in [re.match(rf'{lid}[BU](\d+)$', s_)] if m and int(m.group(1)) < 90]
    nid = f'{lid}{pre}{(max(nums) + 1 if nums else 1):02d}'; ids[lid].add(nid)
    pos = max([p['position'] for p in L.get('basket_phrases') or []] + [-1]) + 1
    L.setdefault('basket_phrases', []).append({'id': 'x:' + nid, 'position': pos, 'known_text': k, 'target_text': t})
    known_map[k.lower()].add(n(t)); pid = f'jpn_for_eng:{nid}'
    ops.append([{'op': 'phrase.insert', 'row': {'id': pid, 'seed_number': L['seed_number'], 'lego_index': L['lego_index'], 'lego_id': lid, 'phrase_role': role,
        'position': pos, 'known_text': k, 'target_text': t, 'word_count': len(k.split()), 'lego_count': 1, 'status': L.get('status') or 'draft', 'introduce': True,
        'metadata': {'job': 'cs-968', 'plan': 'cs-960 call E refill', 'pipeline': 'kai-hand-refill'}}}] +
        [{'op': 'audio.link', 'target': 'phrase', 'phrase_id': pid, 'slot': s, 'audio_id': aid} for s, aid in zip(('known', 'target1', 'target2'), a)])
B = os.path.join(D, 'batches')
for j in range(0, len(ops), 25):
    json.dump({'apply': True, 'reason': 'cs #327 jpn call E refill inserts (Kai yes 16 Dec 12:11Z)', 'ops': [o for row in ops[j:j + 25] for o in row]}, open(os.path.join(B, f'ins-{j // 25 + 1:02d}.json'), 'w'), ensure_ascii=False)
with open(os.path.join(D, 'ins-held.tsv'), 'w') as f:
    for h in held: f.write('\t'.join(h) + '\n')
print(f'rows {len(ops)} in {(len(ops) + 24) // 25} batches; held {len(held)}', collections.Counter(h[3] for h in held))
