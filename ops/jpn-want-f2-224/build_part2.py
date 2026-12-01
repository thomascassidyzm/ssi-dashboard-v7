"""cs #224: build ops-part2-<seed>.json for edit-batch from part2-spec.json + a LIVE read (GET :3470/api/production/jpn_for_eng/seeds)
+ audio.jsonl (clips made BEFORE the edit; each must be alive). Make-before-break: new text and its new clips land in ONE op.
usage: python3 -I build_part2.py <live.json> <seed>"""
import json,sys,os
H=os.path.dirname(os.path.abspath(__file__)); live=json.load(open(sys.argv[1])); sn=sys.argv[2]
sp=json.load(open(f'{H}/part2-spec.json'))[sn]
A={}
for r in map(json.loads,open(f'{H}/audio.jsonl')):
    if r.get('ok') and r.get('audioId') and (r.get('alive_bytes') or 0)>1000: A[(r['key'],r['role'],r['text'])]=r['audioId']
S=[s for s in live['seeds'] if s['seed_number']==int(sn)][0]
L={l['lego_id']:l for l in S['legos']}; P={p['id'].split(':')[1]:p for l in S['legos'] for p in l['basket_phrases']}
def aud(key,ja,en=None):
    o={}
    for role in ('target1','target2'):
        a=A.get((key,role,ja)); assert a, f'no live clip {key} {role} {ja}'; o[f'{role}_audio_id']=a
    if en: a=A.get((key,'known',en)); assert a, f'no live clip {key} known {en}'; o['known_audio_id']=a
    return o
ops=[]
s=sp['seed']; set_={'target_text':s['ja'],'target_text_roman':s['ro'],**aud(f'S{sn}',s['ja'])}
if s.get('unapprove'): set_['approved_at']=None
ops.append({'op':'seed.update','seed_number':int(sn),'set':set_,'expect':{'known_text':S['known_text'],'target_text':S['target_text'],'target1_audio_id':S['target1_audio_id']}})
l=sp['lego']; lv=L[l['id']]
ops.append({'op':'lego.update','lego_id':l['id'],'set':{'target_text':l['ja'],'target_text_roman':l['ro'],'components':[{'known':k,'target':t} for k,t in l['components']],**aud(l['id'],l['ja'])},
            'expect':{'known_text':lv['known_text'],'target_text':lv['target_text'],'target1_audio_id':lv['target1_audio_id']}})
for pid,t in sp['phrases'].items():
    p=P[pid]; en=t[2] if len(t)>2 else None
    st={'target_text':t[0],'target_text_roman':t[1],**aud(pid,t[0],en)}
    if en: st['known_text']=en
    ops.append({'op':'phrase.update','phrase_id':p['id'],'set':st,'expect':{k:p[k] for k in ('seed_number','lego_index','known_text','target_text','target1_audio_id')}})
json.dump(ops,open(f'{H}/ops-part2-{sn}.json','w'),ensure_ascii=False,indent=1); print(sn,len(ops),'ops')
