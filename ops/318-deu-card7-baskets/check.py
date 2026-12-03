# cs #318: PURE checker (no DB, no network) over a saved Popty GET /api/production/deu_for_eng/seeds response.
# For each planned edit/insert: untaught target words (rule of cs #310·AO bin/lib.py: words of every LEGO target up to and
# including this LEGO + component rows), ZUT (same English prompt anywhere in the course with a different German answer),
# twin inside the seed (same German as a sibling row or the LEGO debut), and whether the row carries the whole LEGO.
# usage: python3 check.py seeds.json plan.json
import json,sys,re
S=json.load(open(sys.argv[1])); P=json.load(open(sys.argv[2]))
def norm(t): return [w for w in re.sub(r"[^\w' ]"," ",(t or '').lower().replace("’","'")).split() if w]
order=[];L={};rows={}
for s in sorted(S['seeds'],key=lambda s:s['seed_number']):
    for l in sorted(s.get('legos') or [],key=lambda l:l['lego_index']):
        order.append(l['lego_id']);L[l['lego_id']]=(s,l)
        for p in l.get('basket_phrases') or []: rows[p['id'].split(':')[1]]=p
def vocab(lid):
    v=set()
    for x in order:
        s,l=L[x]; v|=set(norm(l['target_text']))
        for p in l.get('basket_phrases') or []:
            if p['phrase_role']=='component': v|=set(norm(p['target_text']))
        if x==lid: break
    return v
gone={o['id'] for o in P['ops'] if o['action']=='del'}
newtext={o['id']:(o['known'],o['target']) for o in P['ops'] if o['action'] in('edit','add')}
k2t={}
for rid,p in rows.items():
    if p['phrase_role'] not in('build','use') or rid in gone: continue
    kt=newtext.get(rid,(p['known_text'],p['target_text']))
    k2t.setdefault(' '.join(norm(kt[0])),{}).setdefault(' '.join(norm(kt[1])),[]).append(rid)
for rid,(k,t) in newtext.items():
    if rid not in rows: k2t.setdefault(' '.join(norm(k)),{}).setdefault(' '.join(norm(t)),[]).append(rid)
for s in S['seeds']:
    for l in s.get('legos') or []:
        k2t.setdefault(' '.join(norm(l['known_text'])),{}).setdefault(' '.join(norm(l['target_text'])),[]).append(l['lego_id'])
chars=0;bad=0
for o in P['ops']:
    rid=o['id'];lid=rid[:8];s,l=L[lid];p=rows.get(rid)
    if o['action']=='del': print(f"{rid} DEL  live: {p['known_text']} | {p['target_text']}" if p else f"{rid} DEL  !! not live"); continue
    k,t=o['known'],o['target'];note=[]
    ut=[w for w in norm(t) if w not in vocab(lid)]
    if ut: note.append(f'UNTAUGHT {ut}')
    z={tt:ids for tt,ids in k2t.get(' '.join(norm(k)),{}).items() if tt!=' '.join(norm(t))}
    if z: note.append(f'ZUT {z}')
    sib=[x for x in L[lid][0]['legos'] for x in [x]]
    tw=[]
    for ll in s['legos']:
        if ' '.join(norm(ll['target_text']))==' '.join(norm(t)): tw.append(ll['lego_id']+'(debut)')
        for q in ll.get('basket_phrases') or []:
            qi=q['id'].split(':')[1]
            if qi==rid or qi in gone or q['phrase_role'] not in('build','use'): continue
            qt=newtext.get(qi,(q['known_text'],q['target_text']))[1]
            if ' '.join(norm(qt))==' '.join(norm(t)): tw.append(qi)
    for rr,(kk,tt) in newtext.items():
        if rr!=rid and rr[:5]==rid[:5] and ' '.join(norm(tt))==' '.join(norm(t)): tw.append(rr)
    if tw: note.append(f'TWIN {sorted(set(tw))}')
    a,b=norm(t),norm(l['target_text']);full=any(a[i:i+len(b)]==b for i in range(len(a)-len(b)+1))
    if not full: note.append('no-full-LEGO')
    c=len(k)+2*len(t);chars+=c
    if any(n.split()[0] in('UNTAUGHT','ZUT','TWIN') for n in note): bad+=1
    print(f"{rid} {o['action'].upper():4} {c:4} {k} | {t}  {'; '.join(note)}")
print('chars (all three clips, before library hits):',chars,' flagged:',bad)
