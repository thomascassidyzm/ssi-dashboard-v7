# Planted-positive calibration for chk2.py (cs #718). Reads a dump FILE, plants one known-bad case per detector
# into a copy in memory, runs chk2.py on it, and says which detectors fired on their plant. Offline only.
import json,copy,subprocess,sys,tempfile,os
d=json.load(open(sys.argv[1])); x=copy.deepcopy(d)
L=x['legos']; P=x['phrases']; S={s['seed_number']:s for s in x['seeds']}
newl=[l for l in L if l['is_new']]
# NOROWS: new LEGO with all rows removed
a=newl[5]; x['phrases']=P=[p for p in P if (p['seed_number'],p['lego_index'])!=(a['seed_number'],a['lego_index'])]
# TAG
b=newl[10]; b['known_text']=b['known_text']+' (formal)'
# NOTINSEED_T / _K
c=newl[20]; c['target_text']='zzplantt'; e=newl[30]; e['known_text']='zzplantk'
# DUP: duplicate a row in a lego
f=copy.deepcopy(P[200]); f['id']='PLANTDUP'; f['position']=999; P.append(f)
# QMARK
g=copy.deepcopy(P[300]); g['id']='PLANTQ'; g['known_text']=g['known_text'].rstrip('.?')+'?'; g['target_text']=g['target_text'].rstrip('.?')+'.'; g['position']=998; P.append(g)
# SEEDNOTPLAYED: seed 7 sentence changed so no row plays it
S[7]['target_text']='Zzplantseed nunca.'
# ZUT: two new legos with same known, different target
h=newl[40]; i=newl[41]; i['known_text']=h['known_text']; i['target_text']='zzplantzut'
# UNTAUGHT: a row early using a never-taught token
u=copy.deepcopy(P[50]); u['id']='PLANTUT'; u['target_text']=u['target_text']+' zzplantut'; u['position']=997; P.append(u)
t=tempfile.NamedTemporaryFile('w',suffix='.json',delete=False); json.dump(x,t); t.close()
out=subprocess.run([sys.executable,os.path.join(os.path.dirname(__file__),'chk2.py'),t.name],capture_output=True,text=True).stdout
os.unlink(t.name)
checks={'NOROWS':f"NOROWS {a['lego_id']}",'TAG':f"TAG {b['lego_id']}",'NOTINSEED_T':f"NOTINSEED_T {c['lego_id']}",
 'NOTINSEED_K':f"NOTINSEED_K {e['lego_id']}",'DUP':'PLANTDUP','QMARK':'PLANTQ','SEEDNOTPLAYED':'SEEDNOTPLAYED',
 'ZUT':'zzplantzut','UNTAUGHT':'UT zzplantut'}
for k,v in checks.items():
  ok = (v in out) if k!='SEEDNOTPLAYED' else any(l.startswith('SEEDNOTPLAYED') and (' 7,' in l or '[7,' in l or ' 7]' in l) for l in out.splitlines())
  print(k,'FIRED' if ok else 'DID NOT FIRE')
