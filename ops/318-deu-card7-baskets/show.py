# cs #318: print card-7 baskets from a saved Popty /api/production/deu_for_eng/seeds response (file, no DB). Pure.
import json,sys,re
S=json.load(open(sys.argv[1]))
ids=sys.argv[2].split(',')
norm=lambda s:re.sub(r'[^\wäöüß ]',' ',(s or '').lower()).split()
def has(t,l):
    a,b=norm(t),norm(l); n=len(b)
    return any(a[i:i+n]==b for i in range(len(a)-n+1))
by={}
for s in S['seeds']:
    for l in s.get('legos') or []: by[l['lego_id']]=(s,l)
for i in ids:
    s,l=by[i]
    print(f"== {i} [{l.get('known_text')} = {l.get('target_text')}] new={l.get('is_new')} seed: {s['known_text']} | {s['target_text']}")
    ph=sorted(l.get('basket_phrases') or [],key=lambda p:p['position'])
    full=0
    for p in ph:
        f=has(p['target_text'],l['target_text']); full+=f
        sil=''.join('k12'[j] if not p.get(k) else '.' for j,k in enumerate(['known_audio_id','target1_audio_id','target2_audio_id']))
        print(f"  {p['id'].split(':')[1]} {p['phrase_role'][0]} {'F' if f else ' '} {sil} {p['known_text']} | {p['target_text']}")
    print(f"  -> rows {len(ph)} full {full}")
