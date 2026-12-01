"""cs #224: final readback against a LIVE read (GET :3470/api/production/jpn_for_eng/seeds). Every op in ops-part1/ops-part2-* must show its
new text and the exact clip ids it set; zero silent slots. usage: python3 -I verify.py <live.json> -> verify.json"""
import json,sys,os,glob
H=os.path.dirname(os.path.abspath(__file__)); live=json.load(open(sys.argv[1]))
S={s['seed_number']:s for s in live['seeds']}; L={l['lego_id']:l for s in live['seeds'] for l in s['legos']}
P={p['id']:p for s in live['seeds'] for l in s['legos'] for p in l['basket_phrases']}
out={'files':{},'problems':[]}
for f in sorted(glob.glob(f'{H}/ops-part*.json')):
    n=0
    for o in json.load(open(f)):
        row={'seed.update':lambda:S.get(o.get('seed_number')),'lego.update':lambda:L.get(o.get('lego_id')),'phrase.update':lambda:P.get(o.get('phrase_id'))}[o['op']]()
        key=o.get('phrase_id') or o.get('lego_id') or o.get('seed_number')
        if not row: out['problems'].append(f'{key} missing'); continue
        for c,v in o['set'].items():
            if c in ('components',): continue
            if row.get(c)!=v: out['problems'].append(f'{key} {c} live={row.get(c)!r} want={v!r}')
        for c in ('known_audio_id','target1_audio_id','target2_audio_id'):
            if not row.get(c): out['problems'].append(f'{key} {c} SILENT')
        n+=1
    out['files'][os.path.basename(f)]=n
json.dump(out,open(f'{H}/verify.json','w'),ensure_ascii=False,indent=1); print(json.dumps(out,ensure_ascii=False)[:1500])
