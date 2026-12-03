import json,os,sys,collections
S=os.environ['CS_SCRATCH']
for c in sys.argv[1:]:
    B=json.load(open(f'{S}/{c}.baskets.json')); card=json.load(open(f'{S}/{c}.card7.json'))
    ids={x['lego'] for x in card}
    D=json.load(open(f'{S}/{c}.dump.json')); cur={l['id']:l['target'] for sd in D['seeds'] for l in sd['legos']}
    seen=collections.defaultdict(collections.Counter)
    for rows in B.values():
        for r in rows:
            for x in (r.get('decomposition') or []):
                if x.get('legoId') in ids: seen[x['legoId']][(x.get('target') or '').strip()]+=1
    for lid in sorted(ids):
        s=seen.get(lid,{})
        diff={k:v for k,v in s.items() if k.lower()!=cur[lid].lower()}
        print(c,lid,'cur=',cur[lid],'| dec:',dict(s) if s else '-', '<<DIFF' if diff else '')
