import json,os,sys
R={}
for line in open('ops/941-ita-jpn-q13/renders.jsonl'):
  x=json.loads(line); R[x['seed']]=x['answer']['audioId']
d=json.load(open(os.environ['CS_SCRATCH']+'/seeds.json'))
S={s['seed_number']:s for s in d['seeds']}
ops=[]
def link(target,key,slot,aid,cur):
  o={"op":"audio.link","target":target,"slot":slot,"audio_id":aid}  # text change in same txn: trigger re-derives the slot first, so no before-state on the link
  o.update(key); ops.append(o)
# seed 9: take row S0009L02U01's Italian (course form: adesso sentence-final, 123 rows vs 1) + its clips
s=S[9]
ops.append({"op":"seed.update","seed_number":9,"set":{"target_text":"Parlo un po' di italiano adesso."},"expect":{"target_text":s['target_text'],"known_text":s['known_text']}})
link("seed",{"seed_number":9},"target1","429b286d-1449-4774-b6bb-76fea74ccfb7",s['target1_audio_id'])
link("seed",{"seed_number":9},"target2","fd13846b-dd91-4c9e-ad98-d28c2a6d17ce",s['target2_audio_id'])
fix={286:'イタリア語を話すのが好きな人。',283:'イタリア語を話す友だち、誰がいる？',285:'彼女、イタリア語話せる。',297:'イタリア語話せる人、あまり知らない。'}
for n,k in fix.items():
  if n not in R: print('NO CLIP for',n,file=sys.stderr); continue
  s=S[n]
  ops.append({"op":"seed.update","seed_number":n,"set":{"known_text":k},"expect":{"known_text":s['known_text'],"target_text":s['target_text']}})
  link("seed",{"seed_number":n},"known",R[n],s['known_audio_id'])
# seed 286 sentence into a played basket (family B held op), USE row under its last new LEGO S0286L01
s=S[286]
row={"id":"ita_for_jpn:S0286L01U06","course_code":"ita_for_jpn","seed_number":286,"lego_index":1,"phrase_role":"use",
 "known_text":fix[286],"target_text":s['target_text'],"position":9,"introduce":True,"status":"draft",
 "word_count":len(s['target_text']),"lego_count":2,
 "metadata":{"canon":"P26","format":"build_use","pipeline":"cs946-q13-seed-sentence","seed_sentence_of":286},
 "decomposition":[{"legoId":None,"target":"Persone","known":"","isGhost":True},{"legoId":None,"target":" che","known":"","isGhost":True},
  {"legoId":"S0286L01","target":" amano","known":"人々が愛している","isGhost":False,"isSalient":True},
  {"legoId":None,"target":" parlare","known":"","isGhost":True},{"legoId":"S0001L02","target":" italiano","known":"イタリア語","isGhost":False},
  {"legoId":None,"target":".","known":"","isGhost":True}]}
ops.append({"op":"phrase.insert","row":row})
for slot,aid in (("known",R[286]),("target1",s['target1_audio_id']),("target2",s['target2_audio_id'])):
  ops.append({"op":"audio.link","target":"phrase","phrase_id":row['id'],"slot":slot,"audio_id":aid})
json.dump({"ops":ops},open('ops/941-ita-jpn-q13/batch.json','w'),ensure_ascii=False,indent=1)
print(len(ops),'ops')
