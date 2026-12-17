import json,re,sys
d=json.load(open(sys.argv[1]))
S={s['seed_number']:s for s in d['seeds']}
out=[]
def sub(t): return re.sub(r'\bhoću\b','želim',t)
for s in d['seeds']:
  n=s['seed_number']
  if not 248<=n<=298: continue
  for l in s['legos']:
    for p in l['basket_phrases']:
      t=p['target_text']
      if n==298 and p['id'].endswith('S0298L01U01'):
        if t!='ne hoću to da radim više': raise SystemExit('S0298 drift '+t)
        nt='ne želim to da radim više'
      elif re.search(r'\bhoću\b',t): nt=sub(t)
      else: continue
      dec=[dict(x,target=sub(x['target'])) for x in (p['decomposition'] or [])]
      if dec and ''.join(x['target'] for x in dec).strip()!=nt.strip(): print('DEC MISMATCH',p['id'],dec)
      out.append({'kind':'phrase','id':p['id'],'role':p['phrase_role'],'known':p['known_text'],'before':t,'after':nt,'dec':dec if dec else None,'t1':p['target1_audio_id'],'t2':p['target2_audio_id']})
L=[l for l in S[248]['legos'] if l['lego_id']=='S0248L03'][0]
out.append({'kind':'lego','id':'S0248L03','known':L['known_text'],'before':L['target_text'],'after':sub(L['target_text']),'components':[dict(c,target=sub(c['target'])) for c in L['components']],'old_components':L['components'],'t1':L['target1_audio_id'],'t2':L['target2_audio_id']})
s=S[248]; out.append({'kind':'seed','id':248,'known':s['known_text'],'before':s['target_text'],'after':sub(s['target_text']),'t1':s['target1_audio_id'],'t2':s['target2_audio_id']})
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
for o in out: print(o['kind'],o['id'],'|',o['before'],'->',o['after'],'| aud',bool(o['t1']))
print(len(out))
