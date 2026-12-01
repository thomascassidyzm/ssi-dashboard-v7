"""cs #224: compare the 101 F2 rows of doc d/cf7654c5 (30 Nov copy) with a LIVE read of
GET :3470/api/production/jpn_for_eng/seeds saved to a file. Files only, no DB.
usage: python3 -I livecheck.py <live.json>  -> live-check.json beside this file"""
import json,sys,os,re
H=os.path.dirname(os.path.abspath(__file__))
live=json.load(open(sys.argv[1])); rows=json.load(open(f'{H}/doc-rows-30nov.json'))
seeds={s['seed_number']:s for s in live['seeds']}
legos={l['lego_id']:l for s in live['seeds'] for l in s['legos']}
phr={p['id'].split(':')[1]:p for s in live['seeds'] for l in s['legos'] for p in l['basket_phrases']}
PROT_LEGOS={'S0151L02','S0107L02','S0291L02','S0102L02','S0088L01','S0402L01'}
SEEDS={88,102,103,107,140,151,159,291,595,596,8,402}
out=[]
for r in rows:
    i=r['id']
    if re.fullmatch(r'S\d+',i): kind='seed'; L=seeds.get(int(i[1:]))
    elif re.fullmatch(r'S\d{4}L\d+',i): kind='lego'; L=legos.get(i)
    else: kind='phrase'; L=phr.get(i)
    seedcopy=kind=='phrase' and any(seeds[n]['target_text']==r['ja'] and seeds[n]['known_text']==r['en'] for n in SEEDS if n in seeds)
    prot= kind!='phrase' or i[:8] in PROT_LEGOS or seedcopy
    rec=dict(r,kind=kind,part=2 if prot else 1,live=bool(L))
    if L:
        rec['live_en']=L['known_text']; rec['live_ja']=L['target_text']
        rec['match']= L['known_text']==r['en'] and L['target_text']==r['ja']
        rec['audio']={k:L.get(k+'_audio_id') for k in ('known','target1','target2')}
    else: rec['match']=False
    out.append(rec)
json.dump(out,open(f'{H}/live-check.json','w'),ensure_ascii=False,indent=1)
from collections import Counter
print(Counter((o['part'],o['kind'],o['match']) for o in out))
for o in out:
    if not o['match']: print('MISMATCH',o['id'],o.get('live_en'),o.get('live_ja'))
