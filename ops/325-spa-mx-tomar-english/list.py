#!/usr/bin/env python3
# cs #325: read-only. From a Popty GET /api/production/spa_mx_for_eng/seeds dump (argv1), list every practice row with a tomar form.
import json,re,sys
d=json.load(open(sys.argv[1]))
TOM=re.compile(r"\b(tom(o|a|as|amos|an|ar|ando|ado|é|aste|ó|aron|aba|aría|arías|ará|aré|e|es|en|emos)|tomarlo|tomarla|tómalo|tómala|tómate|tomarme|tomarte|tomarse)\b",re.I)
out=[]
for s in d['seeds']:
  for l in s['legos']:
    for p in l['basket_phrases']:
      if TOM.search(p.get('target_text') or ''):
        out.append(dict(seed=s['seed_number'],lego=l['lego_id'],lego_pair=f"{l['known_text']} | {l['target_text']}",id=p['id'],role=p.get('phrase_role'),known=p['known_text'],target=p['target_text'],ka=p.get('known_audio_id'),t1=p.get('target1_audio_id'),t2=p.get('target2_audio_id')))
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
for r in out: print(r['id'].split(':')[1],r['role'],'|',r['known'],'|',r['target'],'| LEGO',r['lego_pair'])
print(len(out))
