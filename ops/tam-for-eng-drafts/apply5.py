#!/usr/bin/env python3
"""Pass 5 (cs #927, Kai GO 17 Dec 11:13Z "text only"): applies the pass-4 plan to the text drafts, holding
seeds that need a judgement call. Reads pass3-after + pass4-proposed; writes seeds-2026-12-17-pass5-after.json
and changes5.json. Text only: no Popty, DB or audio (no tam_for_eng course exists in Popty)."""
import json
HOLD = {510: 'D: Jaffna போட்டா for போயிட்டா, no online source found to cite; native check in January',
        517: 'D: Jaffna போட்டினம் for போயிட்டினம், no online source found to cite; native check in January',
        620: 'A: the fix drops "very" from the seed; changing the meaning is Kai\'s call',
        34:  'A: the fix drops "other" from the seed; changing the meaning is Kai\'s call'}
CITE = {'A': 'canon L35 (no gap in a known prompt)', 'B': 'canon: a gloss is plain English, no tags',
        'C': 'canon ZUT: the gloss says only what the English says', 'D': 'Jaffna variety (rulebook)',
        'E': 'builder syllable counter (cs #969)', 'F': 'canon ZUT: the gloss says only what the English says'}
p3 = json.load(open('seeds-2026-12-15-pass3-after.json')); p4 = json.load(open('seeds-2026-12-16-pass4-proposed.json'))
ch4 = json.load(open('changes4.json'))
for n in HOLD: p4[str(n)] = p3[str(n)]
out = [dict(c, cite=' + '.join(CITE[f] for f in c['fam'].split('+'))) for c in ch4 if c['seed'] not in HOLD]
json.dump(p4, open('seeds-2026-12-17-pass5-after.json', 'w'), ensure_ascii=False, indent=1)
json.dump(dict(applied=out, held=[dict(seed=n, reason=r) for n, r in sorted(HOLD.items())]),
          open('changes5.json', 'w'), ensure_ascii=False, indent=1)
print('applied', len(out), 'held', len(HOLD))
