#!/usr/bin/env python3
"""cs #897: turn live-compare.json into the live plan — what is applied, re-derived or held — and ZUT-check it.

  python3 live_plan.py <seeds.json> > live-plan.json

RE-DERIVED: rows #455's P9 rewrites changed after the 1 Dec QA copy. Same rule on the CURRENT live wording:
dovere (devo/dobbiamo/deve/debba/dovevi/doveva...) => "have to / has to / had to"; no dovere left => dropped (no edit).
Two rows (S0325L04U02, S0353L01U06) were not in the plan's 17-row #455 note but drifted the same way (dovere kept,
English re-worded by the P9 band); they are re-derived the same way and flagged.
ZUT (canon K4; both sides compared case- and punctuation-blind, '?' kept): after the edit, a changed English may not be the English of any other live seed / LEGO / phrase with
a different Italian. A clash HOLDS the row that creates it; no new English is invented.
"""
import json, re, sys

cmp_ = json.load(open(__file__.rsplit('/', 1)[0] + '/live-compare.json'))
seeds = json.load(open(sys.argv[1]))['seeds']

REDERIVE = {
    'S0059L02U05': "I'm not sure what I have to do today",
    'S0106L01U04': "we don't have to feel like that when you speak quickly",
    'S0106L03U01': 'I think that we just have to work hard',
    'S0106L03U08': 'if we want to speak Italian, we just have to work hard',
    'S0207L02U02': "you had to help me, but you didn't want to",
    'S0207L02U04': 'you had to tell me the truth',
    'S0210L02U03': "we have to understand why it's not working",
    'S0325L01U03': 'I think that he has to ask for help',
    'S0326L01U01': "I don't think that she has to come, because we've got time",
    # beyond the 17: same P9 drift, dovere kept
    'S0325L04U02': 'I think that he has to consider what you said',
    'S0353L01U06': 'she had to leave early this morning',
}
BEYOND_17 = {'S0325L04U02', 'S0353L01U06'}
DROP_NO_DOVERE = {'S0293L01U04', 'S0397L01U05', 'S0428L01U04', 'S0428L02U04', 'S0434L02U05', 'S0440L02U05',
                  'S0442L02U03', 'S0447L01U04'}

def norm(s):
    return re.sub(r'\s+', ' ', re.sub(r'[.,!;:"]+', ' ', (s or '').lower().replace('’', "'"))).strip()

# live prompt index: english -> {(italian, rowid)}
rows_live = []
for s in seeds:
    rows_live.append(('seed%d' % s['seed_number'], s['known_text'], s['target_text']))
    for l in s.get('legos') or []:
        rows_live.append((l['lego_id'], l['known_text'], l['target_text']))
        for p in l.get('basket_phrases') or []:
            rows_live.append((p['id'].split(':')[-1], p['known_text'], p['target_text']))

out = {'apply': [], 'held': [], 'dropped': [], 'flags': []}
final_known = {}
for r in cmp_:
    rid = r['id']
    if r['state'] == 'drift':
        if rid in DROP_NO_DOVERE:
            out['dropped'].append({'id': rid, 'live_known': r['live_known'], 'live_target': r['live_target'],
                                   'why': '#455 P9 rewrite removed dovere from this row; nothing to move'})
            continue
        if rid in REDERIVE:
            r = {**r, 'known_new': REDERIVE[rid], 'known_old': r['live_known'], 'target_unchanged': r['live_target'],
                 'rederived': True}
            if rid in BEYOND_17:
                out['flags'].append({'id': rid, 'flag': 'drifted like the #455 rows though not in the 17-row note; re-derived from live wording'})
        else:
            out['held'].append({'id': rid, 'kind': r['row_type'], 'live_known': r['live_known'], 'live_target': r['live_target'],
                                'why': 'DRIFT: live text no longer the plan before'})
            continue
    elif r['state'] != 'match':
        out['held'].append({'id': rid, 'kind': r['row_type'], 'why': r['state']})
        continue
    final_known[rid] = r['known_new']
    out['apply'].append(r)

# ZUT on the end state (intros are not prompts)
index = {}
for rid, k, t in rows_live:
    k2 = final_known.get(rid, k)
    index.setdefault(norm(k2), set()).add((norm(t), rid))
clash = []
for r in out['apply']:
    if r['row_type'] == 'intro':
        continue
    targets = {t for t, _ in index.get(norm(r['known_new']), set())}
    if len(targets) > 1:
        others = sorted((t, i) for t, i in index[norm(r['known_new'])] if t != norm(r['target_unchanged']))
        clash.append({'id': r['id'], 'known_new': r['known_new'], 'target': r['target_unchanged'], 'others': others})
clash_ids = {c['id'] for c in clash}
for c in clash:
    out['held'].append({'id': c['id'], 'kind': next(x['row_type'] for x in out['apply'] if x['id'] == c['id']),
                        'live_known': next(x['known_old'] for x in out['apply'] if x['id'] == c['id']),
                        'why': 'ZUT: new English "%s" is already the English of %s' % (c['known_new'],
                               '; '.join('%s (%s)' % (i, t) for t, i in c['others']))})
out['apply'] = [r for r in out['apply'] if r['id'] not in clash_ids]
out['zut_clash'] = clash
json.dump(out, sys.stdout, indent=1, ensure_ascii=False)
