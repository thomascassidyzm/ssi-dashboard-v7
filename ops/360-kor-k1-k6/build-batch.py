#!/usr/bin/env python3
# cs #360·AQ: turn the #327·AQ plan (ops/plans-kai-7dec/kor_for_eng-plan.json, K1-K6) into an edit-batch body.
# Every op carries expect = the plan's copy text, so any live drift aborts (and is held). KEEP rows emit nothing.
# usage: build-batch.py [--only PID,PID] [--skip PID,PID] > batch.json
import json,sys,os
here=os.path.dirname(os.path.abspath(__file__));C='kor_for_eng'
P=json.load(open(os.path.join(here,'../plans-kai-7dec/kor_for_eng-plan.json')))['rows']
arg=lambda f:(sys.argv[sys.argv.index(f)+1].split(',') if f in sys.argv else None)
only,skip=arg('--only'),arg('--skip') or []
ops=[]
for r in P:
  if r['act']=='KEEP' or r['pid'] in skip or (only and r['pid'] not in only): continue
  e={'known_text':r['known'],'target_text':r['target'],'phrase_role':r['type']}
  if r['act']=='DELETE': ops.append({'op':'phrase.delete','phrase_id':f"{C}:{r['pid']}",'expect':e})
  else:
    s={}
    if r['nk']!=r['known']: s['known_text']=r['nk']
    if r['nt']!=r['target']: s['target_text']=r['nt']
    ops.append({'op':'phrase.update','phrase_id':f"{C}:{r['pid']}",'set':s,'expect':e})
json.dump({'ops':ops},sys.stdout,ensure_ascii=False,indent=1)
