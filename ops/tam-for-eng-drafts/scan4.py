#!/usr/bin/env python3
"""Pass-4 scan (cs #828): read-only checks of seeds-2026-12-15-pass3-after.json against the canon and the
course-builder's own blocking gates. Writes scan4.json (every hit, by check) and prints counts. Text only."""
import json, re, collections, sys
from clashes import clashes
from edits2 import ACCEPTED

def tsyl(t):  # the builder's counter (language-config.cjs tamilSyllables, cs #969)
    n = 0
    for i, ch in enumerate(t):
        c = ord(ch); nx = ord(t[i+1]) if i+1 < len(t) else 0
        if 0x0B85 <= c <= 0x0B94: n += 1
        elif 0x0B95 <= c <= 0x0BB9 and nx != 0x0BCD: n += 1
    return n
def ewords(t): return re.findall(r"[a-z']+", t.lower().replace('’', "'"))
def scan(d):
    seeds = sorted(d.values(), key=lambda s: s['n'])
    H = collections.defaultdict(list)
    for s in seeds:
        n, en, ta, L = s['n'], s['en'], s['ta'], s['legos']
        for l in L:
            sy = tsyl(l[0])
            if sy > 8: H['syl_over_8'].append(dict(n=n, ta=l[0], en=l[1], syl=sy, stated=l[2]))
            if str(sy) != str(l[2]): H['syl_stated_wrong'].append(dict(n=n, ta=l[0], syl=sy, stated=l[2]))
            if '…' in l[1] or '...' in l[1]: H['gap_known_L35'].append(dict(n=n, ta=l[0], en=l[1], seed_en=en))
            if re.search(r'[()/\[\]]', l[1] + l[0]): H['tag_or_slash'].append(dict(n=n, ta=l[0], en=l[1]))
            extra = [w for w in ewords(l[1]) if w not in ewords(en)]
            if extra: H['known_word_not_in_seed_L26'].append(dict(n=n, en=l[1], extra=extra, seed_en=en))
            if l[0] not in ta: H['target_not_in_seed'].append(dict(n=n, ta=l[0], seed_ta=ta))
        joined = ' '.join(l[0] for l in L)
        norm = lambda x: re.sub(r'[\s,.?!]+', ' ', x).strip()
        if sorted(norm(joined).split()) != sorted(norm(ta).split()):
            H['tiling'].append(dict(n=n, ta=ta, legos=joined))
        if len(ta) / max(1, len(en)) > 2.5 or len(en) / max(1, len(ta)) > 2.5: H['length_ratio_seed'].append(dict(n=n, en=en, ta=ta))
        if s.get('syl') is not None and int(s['syl']) != tsyl(ta): H['seed_syl_stated_wrong'].append(dict(n=n, syl=tsyl(ta), stated=s['syl']))
    # ZUT: one English gloss -> >1 Tamil form; split accepted vs new
    cl = clashes(d)
    H['zut_clash'] = [dict(gloss=g, forms={k: sorted(set(v)) for k, v in f.items()}) for g, f in sorted(cl.items())]
    # reverse (harmless, K3) but flag K24: early (first use < seed 60) basic words
    rev = collections.defaultdict(lambda: collections.defaultdict(list))
    for s in seeds:
        for l in s['legos']: rev[l[0]][l[1].strip().lower()].append(s['n'])
    H['reverse_k24_early'] = [dict(ta=t, glosses={g: v for g, v in m.items()}) for t, m in rev.items()
                             if len(m) > 1 and min(min(v) for v in m.values()) <= 60]
    # dialect: Indian/standard colloquial markers that Jaffna/SL speech does not use (rulebook register)
    INDIAN = {'ேன்$': 'Indian 1sg -ēn (SL -an: போறன்)', 'ரொம்ப': 'romba (SL: நல்லா / சரியா)', 'பேச': 'pēsa (SL: கதைக்க)',
              '^இங்க$': 'inga (SL இஞ்சை)', '^அங்க$': 'anga (SL அங்கை)', '^எங்க$': 'enga (SL எங்கை)', 'இப்போ': 'ippō (SL இப்ப)',
              '^கிட்ட$': 'kitta (SL -இட்டை)', '^இல்ல$': 'illa (SL இல்லை)', 'ஆமா': 'aamaa (SL ஓம்)', 'பண்ண': 'panna (SL செய்ய)',
              'உடைய$': '-udaiya (SL -இன்ரை)', 'றேன்': '-rēn (SL -றன்)', 'கிறேன்': '-kirēn (SL -கிறன்)', 'தண்ணீ$': '',
              'பையன்': 'paiyan (SL பொடியன்)', 'பொண்ணு': 'ponnu (SL பெட்டை)', 'போயிட்ட': 'pōyitta (SL போட்ட)', 'சொல்லுங்க$': '-unga (SL -உங்கோ)'}
    for s in seeds:
        for w in re.findall(r'[஀-௿]+', s['ta']):
            for p, why in INDIAN.items():
                if why and re.search(p, w): H['indian_marker'].append(dict(n=s['n'], word=w, why=why, ta=s['ta'], en=s['en']))
    return H

if __name__ == '__main__':
    F = sys.argv[1] if len(sys.argv) > 1 else 'seeds-2026-12-15-pass3-after.json'
    H = scan(json.load(open(F)))
    if len(sys.argv) < 3: json.dump(H, open('scan4.json', 'w'), ensure_ascii=False, indent=1)
    for k, v in H.items(): print(f'{k:32} {len(v)}')
