# Audio slots whose words changed in this job's applied batches -> slots.json
import json,glob
slots=[]
for f in sorted(glob.glob('ops/792-hin-f2/batch-*.json'))+sorted(glob.glob('ops/792-hin-f2/f2k-*.json')):
  for o in json.load(open(f))['ops']:
    if o['op'] not in ('lego.update','phrase.update'): continue
    s,e=o['set'],o['expect']; key={'legoId':o['lego_id']} if o['op']=='lego.update' else {'phraseId':o['phrase_id']}
    if 'known_text' in s and s['known_text']!=e['known_text']: slots.append(dict(key,role='known',text=s['known_text']))
    if 'target_text' in s and s['target_text']!=e['target_text']:
      for r in ('target1','target2'): slots.append(dict(key,role=r,text=s['target_text']))
json.dump(slots,open('ops/792-hin-f2/slots.json','w'),ensure_ascii=False,indent=1)
u={(x['role'],x['text']) for x in slots}
print(len(slots),'slots',len(u),'unique role/text', sum(len(t) for r,t in u),'chars if all rendered')
