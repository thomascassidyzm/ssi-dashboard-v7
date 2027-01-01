"""Checks an Indian Tamil draft file: python3 check.py seeds-001-007.json  (text files only; no Popty, no database)

Each seed must be exactly its LEGOs joined by spaces; no LEGO over 8 Tamil syllables; one English prompt gives one
Tamil form; NFC, Tamil letters only; no Sri Lankan form left in; every difference names words really in the two lines;
the Sri Lankan line is the one in Kai's pass-5 draft, letter for letter; a line with nothing marked unsure is refused,
because no native speaker has read any of them.
"""
import json, re, subprocess, sys, unicodedata

SL = 'f1d8d8ff0:ops/tam-for-eng-drafts/seeds-2026-12-17-pass5-after.json'
JAFFNA = ['கதை', 'எண்டு', 'விளங்', 'றன்', 'ோடை', 'இண்டைக்கு', 'நாங்கள்', 'நீங்கள்', 'எப்பிடி', 'வசனம்', 'மறுமொழி', 'ஆரோ', 'வேறை']


def syl(t):
    return sum(1 for i, c in enumerate(t)
               if 0xB85 <= ord(c) <= 0xB94 or (0xB95 <= ord(c) <= 0xBB9 and t[i + 1:i + 2] != '\u0bcd'))


bad, gloss = [], {}
draft = json.load(open(sys.argv[1]))['seeds']
sri = json.loads(subprocess.check_output(['git', 'show', SL]))
for s in draft:
    n, ta = s['n'], s['ta']
    if ' '.join(l['ta'] for l in s['legos']) != ta: bad.append((n, 'LEGOs do not tile the seed'))
    if unicodedata.normalize('NFC', ta) != ta or re.search(r'[^\u0b80-\u0bff ]', ta): bad.append((n, 'letters'))
    if s['syl'] != syl(ta): bad.append((n, 'seed syllables'))
    for l in s['legos']:
        if l['syl'] != syl(l['ta']) or l['syl'] > 8: bad.append((n, 'LEGO syllables', l['ta'], syl(l['ta'])))
        if gloss.setdefault(l['en'].lower(), l['ta']) != l['ta']: bad.append((n, 'two Tamil forms for', l['en']))
    bad += [(n, 'Sri Lankan form', j) for j in JAFFNA if j in ta]
    if (s['en'], s['sri_lankan']['ta']) != (sri[str(n)]['en'], sri[str(n)]['ta']): bad.append((n, 'not the pass-5 line'))
    for d in s['differences']:
        if d['indian'] not in ta or d['sri_lankan'] not in s['sri_lankan']['ta']: bad.append((n, 'difference', d))
    a, b = set(ta.split()), set(s['sri_lankan']['ta'].split())
    for side, words, key in (('indian', a - b, 'indian'), ('sri_lankan', b - a, 'sri_lankan')):
        named = ' '.join(d[key] for d in s['differences']).split()
        bad += [(n, 'difference not listed', side, w) for w in words if w not in named]
    if not s['unsure']: bad.append((n, 'nothing marked unsure'))
print(f'{len(draft)} seeds, {sum(len(s["legos"]) for s in draft)} LEGO uses, {len(gloss)} different English prompts')
print('\n'.join(map(str, bad)) or 'no faults')
sys.exit(bool(bad))
