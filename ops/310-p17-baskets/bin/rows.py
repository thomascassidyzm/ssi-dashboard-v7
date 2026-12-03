import sys,json,os; sys.path.insert(0,os.path.dirname(__file__)); from lib import C
c=C(sys.argv[1]); S=os.environ['CS_SCRATCH']
H=json.load(open(f'/home/tomcassidy/ssi-evidence/ssi-dashboard-v7/ops/nightly-course-scan/ssi_copy_20261203t033000z/{sys.argv[1]}.hits.json'))['hits']
miss={x['id'] for k in ('lego_absent_absent','lego_absent_near') for x in H.get(k,[])}
for cd in json.load(open(f'{S}/{sys.argv[1]}.card7.json')):
    lid=cd['lego']
    for r in c.B[lid]:
        pid=r['id'].split(':')[-1]
        if pid not in miss or r['phrase_role'] not in('build','use'): continue
        ut=c.untaught(lid,r['target_text']); own=c.own.get(pid)
        if ut or own: print(pid, 'UNTAUGHT',ut, 'OWN',own, '|',r['target_text'])
