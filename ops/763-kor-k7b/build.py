# cs #763·AS k7b: builds delete+insert batches for the K7 template baskets in seeds 614-667 (excl. held S0624L03). Expects from the 7 Dec dump; dry run = live read-back.
import json,re,kor
from rows import R
T=set(l.split('\t')[0] for l in open('../755-kor-eb0b9048/k7-rows.tsv') if 'TEMPLATE' in l)
batches=[[]]; newids=[]
for lid,rows in R.items():
    l=kor.LEGOS[lid]; s=l['seed']; ops=[]
    ids=[p['id'][12:] for p in l['phrases']]
    nb=max([int(i[9:]) for i in ids if re.match(r'S\d{4}L\d\dB\d\d$',i)]+[0]); nu=max([int(i[9:]) for i in ids if re.match(r'S\d{4}L\d\dU\d\d$',i)]+[0])
    for p in l['phrases']:
        i=p['id'][12:]
        if i in T: ops.append({'op':'phrase.delete','phrase_id':p['id'],'expect':{'known_text':p['known'],'target_text':p['target']}})
    for k,(r,kk,tt) in enumerate(rows):
        assert tt and not kor.untaught(tt,s), (lid,tt)
        if r=='B': nb+=1; pid=f'{lid}B{nb:02d}'
        else: nu+=1; pid=f'{lid}U{nu:02d}'
        newids.append(pid)
        ops.append({'op':'phrase.insert','row':{'id':'kor_for_eng:'+pid,'seed_number':s,'lego_index':l['idx'],'known_text':kk,'target_text':tt,'position':900+k+1,'word_count':len(tt),'lego_count':len(tt.split()),'phrase_role':'build' if r=='B' else 'use','metadata':{'job':'cs #763·AS','why':'K7 template basket rebuild, plan d/eb0b9048 + d/34a212f3'}}})
    if len(batches[-1])+len(ops)>100: batches.append([])
    batches[-1]+=ops
for n,b in enumerate(batches,1): json.dump({'ops':b},open(f'k7b-{n}.json','w'),ensure_ascii=False,indent=1)
open('new-ids.txt','w').write('\n'.join(newids)+'\n')
print([len(b) for b in batches], len(newids), sum(o['op']=='phrase.delete' for b in batches for o in b))
