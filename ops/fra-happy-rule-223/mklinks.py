#!/usr/bin/env python3
"""cs #223: render-live.json -> audio.link ops (links.json). The 'plus heureux' slots take the course's existing clips
(EXISTS_IN_LANGUAGE named them); S0485L01's intro text is unchanged, so its old intro clip goes back."""
import json
R=json.load(open('ops/fra-happy-rule-223/render-live.json'))
ops=[]
for r in R:
    if r['status']!=200 or not r['audioId']: continue
    slot=r['role']
    if r['kind']=='phrase': ops.append({"op":"audio.link","target":"phrase","phrase_id":"fra_for_eng:"+r['id'],"slot":slot,"audio_id":r['audioId']})
    else: ops.append({"op":"audio.link","target":"lego","lego_id":r['id'],"slot":slot,"audio_id":r['audioId']})
PH={"target1":"d2285d8a-6d6f-4637-a8ff-9c3545fc61f0","target2":"c4bbb2bf-5664-48d9-8703-2e3816aff098"}
for s,a in PH.items():
    ops.append({"op":"audio.link","target":"lego","lego_id":"S0485L01","slot":s,"audio_id":a})
    ops.append({"op":"audio.link","target":"phrase","phrase_id":"fra_for_eng:S0485L01B01","slot":s,"audio_id":a})
ops.append({"op":"audio.link","target":"lego","lego_id":"S0485L01","slot":"presentation","audio_id":"c9308b09-5cf6-4ac9-8778-76889c21153d"})
json.dump(ops,open('ops/fra-happy-rule-223/links.json','w'),indent=1); print(len(ops),'link ops')
