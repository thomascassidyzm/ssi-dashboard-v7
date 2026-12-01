#!/usr/bin/env python3
"""cs #223: from an edit-batch answer, the final state of every touched row: any audio slot left null?"""
import json,sys
t=open(sys.argv[1]).read(); d=json.loads(t[:t.rfind('}')+1])
fin={}
for r in d['results']:
    if r['op'] in('lego.update','phrase.update','audio.link') and r.get('after'):
        k=r['after'].get('lego_id') or r['after'].get('id'); fin[k]=r['after']
bad={k:[s for s in('known_audio_id','target1_audio_id','target2_audio_id') if s in a and not a[s]] for k,a in fin.items()}
bad={k:v for k,v in bad.items() if v}
print(d.get('ok'),d.get('event_id'),len(fin),'rows; silent:',bad or 'none')
