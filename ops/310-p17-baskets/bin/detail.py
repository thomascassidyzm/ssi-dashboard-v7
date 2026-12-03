import json,sys,os,collections
c=sys.argv[1]; S=os.environ['CS_SCRATCH']
B=json.load(open(f'{S}/{c}.baskets.json'))
D=json.load(open(f'{S}/{c}.dump.json'))
H=json.load(open(f'/home/tomcassidy/ssi-evidence/ssi-dashboard-v7/ops/nightly-course-scan/ssi_copy_20261203t033000z/{c}.hits.json'))['hits']
miss={x['id'] for k in ('lego_absent_absent','lego_absent_near') for x in H.get(k,[])}
L={};SEED={}
for sd in D['seeds']:
    SEED[sd['n']]=sd
    for l in sd['legos']: L[l['id']]=l
old={}
for f in [f'/home/tomcassidy/SSi/ssi-dashboard-v7-clean/scripts/romance-sweep/{c}.json']:
    if os.path.exists(f):
        o=json.load(open(f))
        for l in o['legos']: old[l['lego_id']]=(l['known_text'],l['target_text'])
        oldph={p['id']:(p['known_text'],p['target_text']) for p in o['phrases']}
    else: oldph={}
for f in ['frames','frames2']:
    p=f'/home/tomcassidy/SSi/ssi-dashboard-v7-clean/scripts/{f}/{c}.json'
    if os.path.exists(p):
        for x in json.load(open(p)).get('candidates',[]): old.setdefault(x['lego_id'],(x['known'],x['target']))
card=json.load(open(f'{S}/{c}.card7.json'))
only=sys.argv[2:] 
for cd in card:
    lid=cd['lego']
    if only and lid not in only: continue
    l=L.get(lid); sd=SEED[int(lid[1:5])]
    print('='*100); print(f"{lid}  [{l['known']} = {l['target']}] type={l['type']} new={l['is_new']}  played={cd['played']} has={cd['has']} miss={cd['miss']}")
    print(f"  seed {sd['n']}: {sd['known']} / {sd['target']}")
    print(f"  Aug LEGO: {old.get(lid)}")
    sibs=[f"{x['id'][-3:]}:{x['known']}={x['target']}" for x in sd['legos']]
    print('  seed LEGOs:', ' | '.join(sibs))
    comps=[r for r in B[lid] if r['phrase_role']=='component']
    if comps: print('  comps:',' | '.join(f"{r['known_text']}={r['target_text']}" for r in comps))
    for r in B[lid]:
        if r['phrase_role'] not in ('build','use'): continue
        pid=r['id'].split(':')[-1]
        dec=[f"{x.get('legoId')}:{x.get('target')}" for x in (r.get('decomposition') or []) ]
        own=[x.get('target') for x in (r.get('decomposition') or []) if x.get('legoId')==lid]
        op=oldph.get(r['id'])
        flag='MISS' if pid in miss else 'ok  '
        print(f"  {flag} {pid} c{r['created_at'][:10]} u{r['updated_at'][:10]} v{r['version']} | {r['known_text']} / {r['target_text']}")
        print(f"        dec_own={own} dec={' '.join(dec)[:160]}" + (f"  AUG={op}" if op and op!=(r['known_text'],r['target_text']) else ('  AUG=same' if op else '  AUG=absent')))
