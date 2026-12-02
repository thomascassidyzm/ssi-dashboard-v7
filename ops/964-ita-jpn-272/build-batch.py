# cs #964: seed 272 gets its own Japanese prompt (Kai Q13 YES 2 Dec 13:03Z). Writes the batch body only; never touches the DB.
# Reads a fresh GET :3470/api/production/ita_for_jpn/seeds saved to $CS_SCRATCH/seeds.json.
import json,os
NEW='はい、すごくいい考えのようですね。'   # ようだ = the course's taught form for sembra (S0146L01C01); すごくいい carries grande
CLIP=json.load(open('ops/964-ita-jpn-272/render.json'))['audioId']
d=json.load(open(os.environ['CS_SCRATCH']+'/seeds.json'))
s={x['seed_number']:x for x in d['seeds']}[272]
assert s['known_text']=='はい、それはいい考えですね。' and s['target_text']=='Sì, sembra una grande idea.', 'drift: HOLD'
ops=[{"op":"seed.update","seed_number":272,"set":{"known_text":NEW},"expect":{"known_text":s['known_text'],"target_text":s['target_text'],"known_audio_id":s['known_audio_id']}},
     {"op":"audio.link","target":"seed","seed_number":272,"slot":"known","audio_id":CLIP}]
ids={p['id'] for L in s['legos'] for p in L['basket_phrases']}
pid='ita_for_jpn:S0272L01U05'; assert pid not in ids
row={"id":pid,"course_code":"ita_for_jpn","seed_number":272,"lego_index":1,"phrase_role":"use",
 "known_text":NEW,"target_text":s['target_text'],"position":8,"introduce":True,"status":"draft",
 "word_count":len(s['target_text']),"lego_count":1,"lego_position":"middle",
 "metadata":{"canon":"P26","format":"build_use","pipeline":"cs964-q13-seed-sentence","seed_sentence_of":272}}
ops.append({"op":"phrase.insert","row":row})
for slot,aid in (("known",CLIP),("target1",s['target1_audio_id']),("target2",s['target2_audio_id'])):
  ops.append({"op":"audio.link","target":"phrase","phrase_id":pid,"slot":slot,"audio_id":aid})
json.dump({"ops":ops},open('ops/964-ita-jpn-272/batch.json','w'),ensure_ascii=False,indent=1)
print(len(ops),'ops')
