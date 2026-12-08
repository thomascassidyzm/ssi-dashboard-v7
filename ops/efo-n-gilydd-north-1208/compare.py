# Compares #801's original "before" rows with a later run's rows (dry-run "after" or a live re-read).
import json,sys
def tbl(r):
    op=r['op']
    if op=='audio.link': return 'lego' if 'lego_id' in (r.get('key') or {}) else 'phrase'
    return op.split('.')[0]
def rows(results, which, first):
    out={}
    for r in results:
        row=r.get(which)
        if not row or 'id' not in row: continue
        k=(tbl(r),row['id'])
        if first and k in out: continue
        out[k]=row
    return out
SKIP={'updated_at','tiles_refreshed_at','last_edited_at','last_edited_by','edited_at','edited_by'}
def compare(orig, end):
    res=[]
    for k,o in orig.items():
        e=end.get(k)
        if e is None: res.append({'table':k[0],'id':k[1],'ok':False,'why':'not read back'}); continue
        diffs={x:{'before':o.get(x),'now':e.get(x)} for x in set(o)|set(e) if x not in SKIP and o.get(x)!=e.get(x)}
        res.append({'table':k[0],'id':k[1],'ok':not diffs,'diffs':diffs})
    return res
if __name__=='__main__':
    a=json.load(open(sys.argv[1]))['response']['results']; d=json.load(open(sys.argv[2]))['results']
    orig=rows(a,'before',True); end=rows(d,'after',False)
    res=compare(orig,end)
    bad=[r for r in res if not r['ok']]
    print(len(res),'rows,',len(bad),'differ')
    for b in bad: print(json.dumps(b,ensure_ascii=False)[:400])
