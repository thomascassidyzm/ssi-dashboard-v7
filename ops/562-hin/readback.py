# readback.py: live course (Popty read route) against every applied batch: text, order, deletions, and each once-voiced slot voiced with the clip the render route answered.
import json,glob,subprocess,collections,re
live=json.loads(subprocess.run(['curl','-s','localhost:3470/api/production/hin_for_eng/seeds'],capture_output=True,text=True).stdout);json.dump(live,open('live-after.json','w'),ensure_ascii=False)
S={};G={};P={}
for s in live['seeds']:
  S[s['seed_number']]=s
  for l in s['legos']:
    G['S%04dL%02d'%(l['seed_number'],l['lego_index'])]=l
    for p in l['basket_phrases']: P[p['id']]=p
old=json.load(open('live.json'));OP={p['id']:p for p in old['phrases']};OG={l['lego_id']:l for l in old['legos']};OS={s['seed_number']:s for s in old['seeds']}
bs=sorted(f[7:9] for f in glob.glob('result-??.json'))
clip={}
for f in('render-pre.jsonl','render-post.jsonl'):
  try:
    for l in open(f):
      j=json.loads(l)
      if j['res'].get('ok'): clip[(j['role'],j['text'])]=j['res']['audioId']
  except FileNotFoundError: pass
bad=[];n=collections.Counter()
A=('known_audio_id','target1_audio_id','target2_audio_id')
for b in bs:
  for o in json.load(open(f'batches/batch-{b}.json'))['ops']:
    n[o['op']]+=1
    if o['op']=='phrase.delete':
      if o['phrase_id'] in P: bad.append(('not deleted',o['phrase_id']))
      continue
    if o['op']=='lego.delete':
      if o['lego_id'] in G: bad.append(('not deleted',o['lego_id']))
      continue
    if o['op']=='seed.update': k=o['seed_number'];r=S.get(k);q=OS[k]
    elif o['op'].startswith('lego'): k=o.get('lego_id') or 'S%04dL%02d'%(o['row']['seed_number'],o['row']['lego_index']);r=G.get(k);q=OG.get(k)
    else: k=o.get('phrase_id') or o['row']['id'];r=P.get(k);q=OP.get(k)
    if not r: bad.append(('missing',k));continue
    want=o.get('set') or {x:o['row'][x] for x in('known_text','target_text','position') if x in o['row']}
    for c,v in want.items():
      if c in r and r[c]!=v and c!='components': bad.append(('differs',k,c,r[c],v))
    comp=str(k).split(':')[-1][8:9]=='C'
    for a in A:
      role=a.split('_')[0];t=r['known_text' if role=='known' else 'target_text']
      if not r.get(a):
        n['component row silent' if comp else 'SILENT']+=1
        if (q and q.get(a)) or not comp: bad.append(('SILENT',k,a,'had audio' if q and q.get(a) else 'new'))
      else:
        n['voiced']+=1
        e=clip.get((role,t))
        if e and e.lower()!=r[a].lower(): bad.append(('other clip',k,a,r[a],e))
    if o['op'].startswith('lego') and not r.get('presentation_audio_id') and 'presentation_audio_id' in r: bad.append(('no intro',k))
print('batches',bs,dict(n),'problems',len(bad))
for x in bad[:40]: print(x)
ch={i for i in OP if i not in P}|{i for i in P if i not in OP}
exp={o.get('phrase_id') or o.get('row',{}).get('id') for b in bs for o in json.load(open(f'batches/batch-{b}.json'))['ops']}
un=[i for i in ch if i not in exp];print('rows appeared/gone that this job did not touch',un[:10])
sil=lambda D:sum(1 for i,p in D.items() if i.split(':')[1][8]!='C' and any(not p.get(a) for a in A));print('silent non-component rows before/now',sil(OP),sil(P))
# Sort the problems: silent before the job, new row in a basket that had no audio at all, or a real fault.
vb=collections.Counter(p['id'].split(':')[1][:8] for p in old['phrases'] if p.get('target1_audio_id') and p['phrase_role']!='component')
c=collections.Counter();real=[]
for x in bad:
  if x[0]=='SILENT' and x[3]=='new' and ':' in str(x[1]):
    if x[1] in OP: c['silent before too']+=1;continue
    if not vb[x[1].split(':')[1][:8]]: c['new row, basket had no audio']+=1;continue
  real.append(x)
print('SORTED',dict(c),'REAL',real)
print('lowest silent-before seeds',sorted({x[1].split(':')[1][:8] for x in bad if x[0]=='SILENT'})[:6])
