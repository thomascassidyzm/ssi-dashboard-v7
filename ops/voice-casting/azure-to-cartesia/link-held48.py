#!/usr/bin/env python3 -I
"""cs #286: re-point the held #386 slots at the Cartesia clips day 9 already rendered for their LIVE text.
HTTP only (Popty link-clip: text + cast-voice checked, replace:true + expectCurrent = the holder read in the same step, nothing deleted).
usage: link-held48.py <verify2.json> [--go]   (no --go = dryRun)"""
import json,sys,urllib.request,os
v=json.load(open(sys.argv[1])); go='--go' in sys.argv
def post(c,links):
    req=urllib.request.Request(f'http://localhost:3470/api/production/{c}/link-clip',json.dumps({'links':links,'dryRun':not go}).encode(),{'Content-Type':'application/json','x-agent-id':'kai-azure-to-cartesia'})
    try: return json.load(urllib.request.urlopen(req,timeout=60))['results']
    except urllib.error.HTTPError as e: return json.load(e)['results']
out=[]
for x in v:
    if x['holderOk'] or not str(x['holderVoice']).startswith('azure_'): continue
    s=x['slot']; ref={'legoId':s} if ':' not in s else {'phraseId':s}
    r=post(x['course'],[{**ref,'role':x['role'],'audioId':x['audioId'],'replace':True,'expectCurrent':x['before']}])[0]
    out.append(dict(slot=s,role=x['role'],audioId=x['audioId'],was=x['before'],ok=r.get('ok'),changed=r.get('changed'),code=r.get('code'),voice=r.get('voiceId'),err=r.get('error')))
    print(s,x['role'],r.get('ok'),r.get('changed'),r.get('code'),flush=True)
json.dump(out,open(sys.argv[1].replace('.json',('-linked' if go else '-dry')+'.json'),'w'),ensure_ascii=False,indent=1)
