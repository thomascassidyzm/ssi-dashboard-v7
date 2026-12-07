#!/usr/bin/env python3
# cs #377: one edit-batch = the #360 text ops (batch.json) + audio.link for every changed slot, from renders-real.jsonl.
# A FIX/REWORD row whose changed slot has no clip (refused / ceiling) is HELD: neither its text op nor its links are sent.
# usage: build-apply.py > apply.json   (held pids → held.json)
import json,os,sys
h=os.path.dirname(os.path.abspath(__file__));C='kor_for_eng'
B=json.load(open(os.path.join(h,'batch.json')))['ops']
R=[json.loads(l) for l in open(os.path.join(h,'renders-real.jsonl')) if l.strip()]
clip={}
for r in R: clip.setdefault(r['pid'],{})[r['role']]=r.get('audioId') if r.get('ok') else None
ops,links,held=[],[],{}
for o in B:
  pid=o['phrase_id'].split(':')[1]
  if o['op']=='phrase.delete': ops.append(o); continue
  need=(['known'] if 'known_text' in o['set'] else [])+(['target1','target2'] if 'target_text' in o['set'] else [])
  got=clip.get(pid,{})
  miss=[s for s in need if not got.get(s)]
  if miss: held[pid]=miss; continue
  ops.append(o)
  for s in need: links.append({'op':'audio.link','target':'phrase','phrase_id':o['phrase_id'],'slot':s,'audio_id':got[s]})
json.dump(held,open(os.path.join(h,'held.json'),'w'),indent=1)
print(f"text {len(ops)} links {len(links)} held {len(held)}",file=sys.stderr)
json.dump({'ops':ops+links},sys.stdout,ensure_ascii=False,indent=1)
