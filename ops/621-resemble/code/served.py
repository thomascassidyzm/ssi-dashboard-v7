"""For linked takes: does the learner app's own address now give the new file, is it the take that was checked, is the old file still there?
  served.py [max]"""
import json,sys,subprocess,hashlib
from concurrent.futures import ThreadPoolExecutor
S='/home/tomcassidy/.local/state/popty-enhancement/';N=int(sys.argv[1]) if len(sys.argv)>1 else 6
g=lambda u:subprocess.run(['curl','-sL','-m','20','-w','%{http_code}',u],capture_output=True).stdout
md=lambda b:hashlib.md5(b).hexdigest()[:8]
def one(t):
    a=g('https://saysomethingin.app/api/audio/'+t['audioId']);n=g('https://audio.ssicdn.com/'+t['resultKey']);o=g('https://audio.ssicdn.com/'+t['fromKey'])
    try:p=open(S+'prepared/'+t['audioId']+'.mp3','rb').read()
    except OSError:p=b''
    v='new' if a[:-3]==n[:-3] else 'OLD' if a[:-3]==o[:-3] else 'OTHER'
    return t['audioId'][:8],'app gives:'+v,a[-3:].decode(),len(a)-3,'new = checked take:',md(n[:-3])==md(p),'old kept:',o[-3:].decode()
d=[t for t in json.load(open(S+'queue.json'))['items'] if t.get('reason')=='linked'][-N:] if N>0 else []
with ThreadPoolExecutor(6) as ex:
    for r in ex.map(one,d):print(*r)
