#!/usr/bin/env python3
"""READ-ONLY, files only (cs #304·AO). No database access: reads script-view dumps written by ../silent-fill-694/dump-course.py.
  plan.py plan <dumpdir> <out slots.json>      list card 1's empty slots (Kai YES 3 Dec 10:01Z, d/4555de7f)
  plan.py precheck <dumpdir> <slots.json>      re-read a FRESH dump before a write batch; hold what moved
  plan.py hold <course> <slots.json> <reason> <row...>   hold named rows (card 3, Kai 3 Dec: reworded/deleted there)
Why not ../silent-fill-694/plan.py: its course list is fixed (deu/zho/spa_for_eng are not in it) and it needs #447's reports.
Played row = the #482/#694 definition (a new LEGO's lego_debut/build/use phrase) PLUS the rows card 1 names by id.
Scope (the brief): target1/target2 empty slots; deu_for_eng seeds 1-300 only (seeds above are LISTED, held out_of_scope).
A known slot is filled only when the same row's target slots are also empty and in scope (known cast = Cartesia Tom-006);
any other empty known slot is listed, held. fill.cjs skips every slot whose held_job is non-empty."""
import json, sys, os, collections
COURSES = ['spa_for_eng', 'zho_for_eng', 'ara_for_eng', 'deu_for_eng']
CARD_ROWS = {'spa_for_eng': {'S0182L02U15', 'S0108L01B05'}}   # named on card 1 though outside the played definition / is_new
SL = {'known': 'ka', 'target1': 't1', 'target2': 't2'}
mode, D, OUT = sys.argv[1:4]
def rows(c):
    for s in json.load(open(f'{D}/{c}.json'))['seeds']:
        for l in s['legos']:
            for p in l['phrases']: yield s, l, p
if mode == 'plan':
    slots = []
    for c in COURSES:
        for s, l, p in rows(c):
            pid = p['id'].replace(c + ':', '')
            played = (l['is_new'] and p['type'] in ('lego_debut', 'build', 'use')) or pid in CARD_ROWS.get(c, ())
            if not played: continue
            tgt_empty = [r for r in ('target1', 'target2') if not p.get(SL[r])]
            in_range = not (c == 'deu_for_eng' and s['n'] > 300)
            for role in ('known', 'target1', 'target2'):
                if p.get(SL[role]): continue
                hold = []
                if not in_range: hold.append('out_of_scope:deu_seed_over_300')
                if role == 'known' and not tgt_empty: hold.append('out_of_scope:known_only_row')
                slots.append({'course': c, 'phraseId': p['id'], 'row': pid, 'lego': l['id'], 'seed': s['n'], 'type': p['type'], 'role': role,
                              'text': p['known'] if role == 'known' else p['target'], 'known': p['known'], 'target': p['target'], 'held_job': hold})
    json.dump(slots, open(OUT, 'w'), ensure_ascii=False, indent=0)
    t = collections.defaultdict(collections.Counter)
    for x in slots:
        k = 'held' if x['held_job'] else 'fill'
        t[x['course']][f"{k}:{x['role']}"] += 1
        if not x['held_job']: t[x['course']]['chars_upper'] += len(x['text'] or '')
    for c in COURSES: print(c, 'rows', len({x['row'] for x in slots if x['course'] == c}), dict(t[c]))
elif mode == 'precheck':
    slots = json.load(open(OUT)); live = {}; dumped = set()   # only courses with a dump in <dumpdir> are checked
    for c in COURSES:
        if not os.path.exists(f'{D}/{c}.json'): continue
        dumped.add(c)
        for s, l, p in rows(c): live[p['id']] = p
    n = collections.Counter(); answered = set()   # slots already answered in results/*.jsonl are not re-judged
    rd = os.path.join(os.path.dirname(os.path.abspath(OUT)), '..', 'results')
    for f in os.listdir(rd) if os.path.isdir(rd) else []:
        if f.endswith('.jsonl'): answered |= {json.loads(l).get('key') for l in open(os.path.join(rd, f)) if l.strip()}
    for x in slots:
        if x['held_job'] or x['course'] not in dumped or f"{x['phraseId']}|{x['role']}" in answered: continue
        p = live.get(x['phraseId'])
        if p is None: x['held_job'] = ['gone_since']
        elif p.get(SL[x['role']]): x['held_job'] = ['filled_since']; x['liveAudio'] = p[SL[x['role']]]
        elif (p['known'] if x['role'] == 'known' else p['target']) != x['text']: x['held_job'] = ['text_changed_since']
        else: continue
        n[x['held_job'][0]] += 1
    json.dump(slots, open(OUT, 'w'), ensure_ascii=False, indent=0); print('precheck: held now', dict(n) or 0)
elif mode == 'hold':   # plan.py hold <course> <slots.json> <reason> <row...>: hold named rows (e.g. card 3 will reword/delete them)
    course, reason, ids = D, sys.argv[4], set(sys.argv[5:]); slots = json.load(open(OUT)); n = 0
    for x in slots:
        if x['course'] == course and x['row'] in ids and not x['held_job']: x['held_job'] = [reason]; n += 1
    json.dump(slots, open(OUT, 'w'), ensure_ascii=False, indent=0); print('held', n, 'slots')
