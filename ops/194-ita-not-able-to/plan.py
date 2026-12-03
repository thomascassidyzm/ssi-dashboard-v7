#!/usr/bin/env python3
# cs #200 (brief #194): ita_for_eng block A "non riesco a" -> "I'm not able to" (Kai "1. Yes", 3 Dec 00:24Z).
# plan.py <saved GET :3470/api/production/ita_for_eng/seeds> -> plan.json. Pure: reads files, no database, no HTTP.
# Source of the wording: #980's block A table (source-980.txt, d/01044645). Each live row must match the table's
# "<id> <Italian> <old English> <new English>" exactly, else it is HELD.
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'source-980.txt')).read()
blockA = src[src.index('A. Core: present-tense'):src.index('B. Same split for the other persons')]
IDS = ('S0057 S0057L01 S0057L01/c S0057L01B01 S0057L01B03 S0057L01B04 S0057L01C01 S0057L01U01 S0057L01U02 S0057L01U03 '
       'S0057L01U04 S0057L01U05 S0057L01U06 S0057L01U07 S0057L01U08 S0057L02U02 S0057L02U05 S0058L03U08 S0059L02U08 '
       'S0060L02U02 S0060L02U04 S0061L02U04 S0066L02U04 S0084L01U05 S0091L02U03 S0091L02U08 S0098L04U07 S0113 S0113L01 '
       'S0113L01/c S0113L01B01 S0113L01B03 S0113L01B04 S0113L01U07 S0113L01U08 S0113L01U09 S0131L03U08 S0131L04U07 S0140 '
       'S0140L01U05 S0140L01U08 S0150L02U08 S0180L01U08 S0182L01U04 S0195L01U06 S0195L02U08 S0195L03U06 S0463L02U02 '
       'S0486L01U07 S0489L04U02 S0559L02U03 S0563L02B03 S0564L01U02 S0648L01U12 S0663L01U09').split()
HOLD = {'S0486L01U07': 'taste-safe default: #980 said accept or delete, Kai did not choose (brief)'}
REWORD = {  # #980's five rewordings, verbatim
  'S0113': "why am I not able to remember what you said?", 'S0113L01U09': "why am I not able to remember what you said?",
  'S0113L01B04': "why am I not able to remember?", 'S0113L01U07': "why am I not able to do it like this?",
  'S0489L04U02': "if you don't make me a coffee I'm not able to work"}
def mech(t): return re.sub(r"I can[’']t", "I'm not able to", t, count=1)
d = json.load(open(sys.argv[1])); seeds = {s['seed_number']: s for s in d['seeds']}
legos, phrases = {}, {}
for s in d['seeds']:
    for l in s.get('legos') or []:
        legos[l['lego_id']] = l
        for p in l.get('basket_phrases') or []: phrases[p['id'].split(':', 1)[1]] = p
items = []
for i in IDS:
    it = {'id': i}
    if i.endswith('/c'):
        lid = i[:-2]; l = legos.get(lid); it['kind'] = 'component'; it['lego'] = lid
        comps = l['components'] if l else []
        hit = [k for k, c in enumerate(comps) if re.fullmatch(r"I can[’']t", c['known'])]
        if len(hit) != 1: it.update(status='held', why=f'component "I can\'t" not found once: {comps}'); items.append(it); continue
        k = hit[0]; it.update(italian=comps[k]['target'], old=comps[k]['known'], new="I'm not able to", index=k, components=comps,
                              status='plan', note="#980's /c row for S0057L01 printed 'ricordare | remember'; the component changed is the 'I can't | non riesco a' one")
        items.append(it); continue
    if re.fullmatch(r'S\d{4}', i):
        s = seeds[int(i[1:])]; it.update(kind='seed', seed=int(i[1:]), italian=s['target_text'], old=s['known_text'], clip=s['known_audio_id'])
    elif re.fullmatch(r'S\d{4}L\d{2}', i):
        l = legos.get(i); it.update(kind='lego', italian=l and l['target_text'], old=l and l['known_text'], clip=l and l['known_audio_id'])
    else:
        p = phrases.get(i); it['kind'] = 'phrase'
        if not p: it.update(status='held', why='row gone live'); items.append(it); continue
        it.update(italian=p['target_text'], old=p['known_text'], clip=p['known_audio_id'], role=p['phrase_role'])
    new = REWORD.get(i) or mech(it['old'])
    it['new'] = new
    if i in HOLD: it.update(status='held', why=HOLD[i])
    elif f"{i} {it['italian']} {it['old']} {new} " not in blockA: it.update(status='held', why='live row differs from #980 table (drift) or wording not found')
    else: it['status'] = 'plan'
    it['chars'] = len(new) if it['kind'] != 'component' else 0
    items.append(it)
intros = []
for lid, new in (('S0057L01', "The Italian for: 'I'm not able to remember', is:"), ('S0113L01', "The Italian for: 'I'm not able to', is:")):
    intros.append({'id': 'intro:' + lid, 'kind': 'intro', 'lego': lid, 'new': new, 'chars': len(new), 'status': 'plan',
                   'old_clip': legos[lid]['presentation_audio_id']})
distinct = sorted({x['new'] for x in items if x['status'] == 'plan' and x['kind'] != 'component'})
json.dump({'items': items, 'intros': intros, 'distinct_known': distinct}, open(os.path.join(HERE, 'plan.json'), 'w'), ensure_ascii=False, indent=1)
pl = [x for x in items if x['status'] == 'plan']; hd = [x for x in items if x['status'] == 'held']
print(f"{len(items)} items: {len(pl)} plan, {len(hd)} held; distinct known strings {len(distinct)} = {sum(map(len, distinct))} chars; intros {sum(x['chars'] for x in intros)}")
for x in hd: print('HELD', x['id'], x.get('old'), '|', x.get('why'))
