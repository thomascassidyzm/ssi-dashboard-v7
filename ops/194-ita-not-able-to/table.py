#!/usr/bin/env python3
# cs #200: results table (table.md) from plan.json + readback.json + renders.jsonl. Pure.
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
rb = json.load(open(os.path.join(HERE, 'readback.json')))
spent = {}
for l in open(os.path.join(HERE, 'renders.jsonl')):
    r = json.loads(l); spent[(r['role'], r['text'])] = (r['charsSpent'], r['source'])
seen = set(); tot = 0
L = ["# ita_for_eng: non riesco a → \"I'm not able to\" (block A) — APPLIED (cs #200)", '',
     "Kai: \"1. Yes\" (3 Dec 00:24Z). Wording exactly as #980's block A table (d/01044645), including its 5 rewordings. English (known side) only; Italian and Italian clips untouched. Intros re-said with no \"as in\".", '',
     'Rows written first (edit event c3bdbf43), then clips rendered in the course English voice, then linked (edit event 23b9a645); intros bound by the render route (events 703cfc63, 41a81d11). Read back live after: every changed row shows the new English and points at the new clip.', '',
     '| row | Italian | old English | new English | chars | result | clip |', '|---|---|---|---|---|---|---|']
for r in rb:
    if r['kind'] == 'intro':
        key = ('presentation', r['new'])
    else:
        key = ('known', r.get('new'))
    c, src = spent.get(key, (0, None))
    ch = '' if r['kind'] == 'component' else (str(c) if key not in seen else '0 (same clip)') + (' (library)' if src == 'library' else '')
    if key in spent and key not in seen: tot += c; seen.add(key)
    res = r['result'] + (' — ' + r['why'] if r.get('why') else '')
    clip = (r.get('new_clip') or '')[:8] if r['result'] == 'applied' else ''
    if r['kind'] == 'component': res += ' (LEGO part, text only, no clip)'
    L.append(f"| {r['id']} | {r.get('italian') or ''} | {r.get('old') or ('(intro)' if r['kind']=='intro' else '')} | {r.get('new')} | {ch} | {res} | {clip} |")
from collections import Counter
cnt = Counter(r['result'] for r in rb)
L += ['', f"**Totals:** {cnt.get('applied',0)} applied (54 rows/LEGO parts + 2 intros), {cnt.get('held',0)} held, 0 silent, {tot:,} English characters (46 rendered, 1 from the library).", '',
      '**Held, as the brief set out:** S0486L01U07 "I can\'t stop looking at your eyes" — #980 said accept it or delete the row, and Kai has not chosen. Unchanged.', '',
      '**Not part of this job:** S0399L01U04 "I can\'t waste any more time" (#980 fixes the Italian side, to non posso); S0059L03U08 "I can\'t do it next week" (already non posso, #973); block B (other persons/tenses, not approved).', '',
      "**Note:** #980's table printed the S0057L01 part as \"ricordare | remember\". The part that changed is \"I can't | non riesco a\" → \"I'm not able to\"; \"remember | ricordare\" is untouched.", '',
      'Every new clip is UNHEARD. Listening page: https://watson.saysomethingin.app/k/BTiZ7JcS6dAAedN8tMc4jn/d/5123bc9e']
open(os.path.join(HERE, 'table.md'), 'w').write('\n'.join(L) + '\n'); print(tot, cnt)
