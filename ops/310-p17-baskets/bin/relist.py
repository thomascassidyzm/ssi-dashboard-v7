import json,sys,collections
c=sys.argv[1]; S=sys.argv[2]
H=json.load(open(f'/home/tomcassidy/ssi-evidence/ssi-dashboard-v7/ops/nightly-course-scan/ssi_copy_20261203t033000z/{c}.hits.json'))['hits']
absent={x['id']:('absent',x) for x in H.get('lego_absent_absent',[])}
absent.update({x['id']:('near',x) for x in H.get('lego_absent_near',[])})
B=json.load(open(f'{S}/{c}.baskets.json'))
roles=collections.Counter(r['phrase_role'] for v in B.values() for r in v); print(roles,file=sys.stderr)
out=[]
for lid,rows in B.items():
    played=[r for r in rows if r['phrase_role'] in ('build','use')]
    if not played: continue
    miss=[r for r in played if r['id'].split(':')[-1] in absent]
    has=len(played)-len(miss)
    if miss and has<=1:
        out.append(dict(lego=lid,played=len(played),has=has,miss=len(miss)))
print(c,'LEGOs',len(out),'rows',sum(o['miss'] for o in out))
json.dump(out,open(f'{S}/{c}.card7.json','w'),ensure_ascii=False,indent=0)
