#!/usr/bin/env python3
"""cs #302·AO — turn plan-298.md section 6 into slots.json and check each slot against a live seeds dump.
argv: <dump.json>. A slot passes when its live text equals the plan's 'Now' (the '(was: …)' value, else the text to say)
and its live audio slot is still empty. Section-5 edits are checked on the same rows. Writes slots.json + precheck.json."""
import json, re, sys
d = json.load(open(sys.argv[1]))
L, P = {}, {}
for s in d['seeds']:
    for l in s.get('legos', []):
        L[l['lego_id']] = l
        for p in l.get('basket_phrases', []): P[p['id'].split(':', 1)[1]] = p
sec6 = open('plan-298.md').read().split('## 6.')[1].split('## 7.')[0]
slots = []
for line in sec6.splitlines():
    c = [x.strip() for x in line.strip().strip('|').split('|')]
    if len(c) != 4 or not re.match(r'S\d{4}L\d\d', c[0]): continue
    sid, role, say, action = c
    m = re.match(r'(.*?)\s*\(was: (.*)\)$', say)
    say, was = (m.group(1), m.group(2)) if m else (say, None)
    link = re.search(r'LINK ([0-9a-f-]{36})', action)
    slots.append({'slot': sid, 'role': role, 'say': say, 'was': was,
                  'action': 'LINK' if link else 'RENDER' if action.startswith('RENDER') else 'HELD',
                  'clip': link.group(1) if link else None,
                  'chars': int(re.search(r'(\d+) chars', action).group(1)) if 'chars' in action else 0})
json.dump(slots, open('slots.json', 'w'), ensure_ascii=False, indent=1)
out = []
for x in slots:
    o = L.get(x['slot']) or P.get(x['slot'])
    if not o: out.append({**x, 'ok': False, 'why': 'missing live'}); continue
    side = 'known_text' if x['role'] == 'known' else 'target_text'
    expect = x['was'] if x['was'] else x['say']
    live = o[side]; filled = o.get(x['role'] + '_audio_id')
    ok = live == expect and not filled
    out.append({**x, 'ok': ok, 'live': live, 'liveAudio': filled, **({} if ok else {'why': 'text drift' if live != expect else 'slot filled'})})
json.dump(out, open('precheck.json', 'w'), ensure_ascii=False, indent=1)
n = lambda a: sum(1 for x in slots if x['action'] == a)
print('slots', len(slots), 'LINK', n('LINK'), 'RENDER', n('RENDER'), 'HELD', n('HELD'), 'chars', sum(x['chars'] for x in slots))
for x in out:
    if not x['ok']: print('MISMATCH', json.dumps(x, ensure_ascii=False))
# section 5 delete + LEGOs' other side
for k in ('S0267L02B01', 'S0065L02', 'S0291L01'):
    o = L.get(k) or P.get(k); print(k, o and o['known_text'], '=', o and o['target_text'], [o and o.get(r + '_audio_id') for r in ('known', 'target1', 'target2')])
