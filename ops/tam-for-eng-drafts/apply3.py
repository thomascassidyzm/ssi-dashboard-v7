#!/usr/bin/env python3
"""Pass 3 (cs #684): kinship per Kai 15 Dec — sister = தங்கச்சி thangachchi (younger sister) everywhere,
brother = அண்ணன் annan (older brother), grandfather = அப்பப்பா appappaa (father's father). English unchanged.
Reads seeds-2026-12-15-pass2-after.json, writes seeds-2026-12-15-pass3-after.json + changes3.json."""
import json
SWAP = {  # seed: (old, new) applied to seed ta and LEGO ta
 '233': ('உங்கடை அக்காவை', 'உங்கடை தங்கச்சியை'),
 '284': ('என்ரை அக்காவின்ரை', 'என்ரை தங்கச்சியின்ரை'),
 '332': ('அவற்றை அக்காவுக்கு', 'அவற்றை தங்கச்சிக்கு'),
 '594': ('என்ரை அக்காவோடை', 'என்ரை தங்கச்சியோடை'),
}
d = json.load(open('seeds-2026-12-15-pass2-after.json')); ch = []
for k, (o, n) in SWAP.items():
    s = d[k]; before = s['ta']; assert o in before, k
    s['ta'] = before.replace(o, n)
    for l in s['legos']:
        if l[0] == o: l[0] = n
    ch.append({'seed': int(k), 'en': s['en'], 'before': before, 'after': s['ta']})
assert 'அக்கா' not in json.dumps(d, ensure_ascii=False) and 'தம்பி' not in json.dumps(d, ensure_ascii=False)
json.dump(d, open('seeds-2026-12-15-pass3-after.json', 'w'), ensure_ascii=False, indent=1)
json.dump(ch, open('changes3.json', 'w'), ensure_ascii=False, indent=1)
print(len(ch), 'seeds changed')
