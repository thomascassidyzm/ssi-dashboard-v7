#!/usr/bin/env python3
"""cs #223: ops.json + links.json -> batch-N.json, each text edit travelling WITH its own audio links (no silent window), <=80 ops."""
import json
O=json.load(open('ops/fra-happy-rule-223/ops.json')); L=json.load(open('ops/fra-happy-rule-223/links.json'))
def key(o): return o.get('phrase_id') or o.get('lego_id') or o.get('id')
groups=[]
for o in O:
    groups.append([o]+[l for l in L if key(l)==key(o) and o['op'] in('lego.update','phrase.update')])
used={id(l) for g in groups for l in g[1:]}
left=[l for l in L if id(l) not in used]
if left: groups.append(left)
batches=[[]]
for g in groups:
    if len(batches[-1])+len(g)>80: batches.append([])
    batches[-1]+=g
for i,b in enumerate(batches,1): json.dump(b,open(f'ops/fra-happy-rule-223/batch-{i}.json','w'),ensure_ascii=False,indent=1); print(f'batch-{i}',len(b),'ops; leftover links' if left else '')
