# builds the clip-page spec from renders.jsonl: every NEWLY RENDERED clip, label = row id + role + text
import json,sys,os,urllib.request
out=sys.argv[1]; os.makedirs(out,exist_ok=True); clips=[]
for l in open('ops/fra-encore-again-311/renders.jsonl'):
  a=json.loads(l)
  if a.get('http')!=200 or a.get('source')!='rendered': continue
  f=os.path.join(out,a['audioId']+'.mp3')
  if not os.path.exists(f): open(f,'wb').write(urllib.request.urlopen('https://ssi-audio-stage.s3.eu-west-1.amazonaws.com/'+a['s3Key'],timeout=60).read())
  clips.append({'label':f"{a['phrase_id'].split(':')[1]} {a['role']} — {a['text']}",'file':f})
json.dump({'title':'fra_for_eng card 8 (cs #311): again=encore rows — new clips','intro':f"{len(clips)} new clips (row id, slot, words). Library re-uses not listed. UNHEARD.",'clips':clips},open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
print(len(clips))
