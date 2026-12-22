import json,collections,sys
q=json.load(open('/home/tomcassidy/.local/state/popty-enhancement/queue.json'))
it=q['items']; it=list(it.values()) if isinstance(it,dict) else it
c=collections.Counter(i.get('status') for i in it)
if len(sys.argv)>1:
    n=int(sys.argv[1]); sys.exit(0 if c['ready']+c['held']+c['done']+c['failed']-5>=n or c['failed']>=3 else 1)
print(dict(c),q.get('updatedAt'))
for i in it:
    if i.get('reason') and i.get('reason')!='awaiting-re-record': print(i['audioId'],i['status'],i.get('attempts'),i['reason'][:160])
