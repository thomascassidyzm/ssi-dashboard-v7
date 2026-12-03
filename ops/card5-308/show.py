#!/usr/bin/env python3
"""cs #308·AO — print one seed of a seeds dump (JSON file): sentence, LEGOs (new/old, components, intro audio), every row
with its role and audio-slot fill. argv: <dump.json> <seed_number>..."""
import json, sys
d = json.load(open(sys.argv[1])); want = set(int(x) for x in sys.argv[2:])
f = lambda x: ''.join('K' if x.get('known_audio_id') else '-') + ('1' if x.get('target1_audio_id') else '-') + ('2' if x.get('target2_audio_id') else '-')
for s in d['seeds']:
    if s['seed_number'] not in want: continue
    print(f"SEED {s['seed_number']} {s['status']} [{f(s)}] | {s['known_text']} | {s['target_text']}")
    for l in s.get('legos', []):
        print(f"  LEGO {l['lego_id']} {'NEW' if l['is_new'] else 'old'} {l['type']} {l['status']} [{f(l)}P{'y' if l.get('presentation_audio_id') else '-'}] | {l['known_text']} | {l['target_text']} | comps={json.dumps(l.get('components'),ensure_ascii=False)}")
        for p in sorted(l.get('basket_phrases', []), key=lambda p: (p['phrase_role'], p['position'] or 0)):
            print(f"     {p['id'].split(':')[1]} {p['phrase_role'][:5]} pos={p['position']} {p['status']} [{f(p)}] | {p['known_text']} | {p['target_text']}")
