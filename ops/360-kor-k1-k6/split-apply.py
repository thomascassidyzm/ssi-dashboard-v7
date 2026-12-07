#!/usr/bin/env python3
# cs #377: split apply.json into apply-N.json of <=100 ops (the door's BULK_EDIT cap), keeping each row's text op and its links together.
import json,collections
ops=json.load(open('apply.json'))['ops'];g=collections.OrderedDict()
for o in ops: g.setdefault(o['phrase_id'],[]).append(o)
for v in g.values(): v.sort(key=lambda o:o['op']!='phrase.update' and o['op']!='phrase.delete')
bs,cur=[],[]
for v in g.values():
  if len(cur)+len(v)>95: bs.append(cur);cur=[]
  cur+=v
bs.append(cur)
for i,b in enumerate(bs,1): json.dump({'ops':b},open(f'apply-{i}.json','w'),ensure_ascii=False,indent=1);print(i,len(b))
