exec(open('lib.py').read())
print('--f4 dup within LEGO')
for l,rs in R.items():
  g=collections.defaultdict(list)
  for p in rs: g[(N(p['known_text']),N(p['target_text']))].append(p)
  for k,v in g.items():
    if len(v)>1: print(' || '.join(show(p)+' '+p['phrase_role']+f" pos{p['position']}" for p in v))
print('--f5 one side')
n=0
for p in D['phrases']:
  k=p['known_text'].strip().endswith('?');t=p['target_text'].strip().endswith('?')
  if k!=t: n+=1; print(p['phrase_role'][:2],show(p))
print(n)
for s in D['seeds']:
  if s['known_text'].strip().endswith('?')!=s['target_text'].strip().endswith('?'): print('SEED',s['seed_number'],aud(s),s['known_text'],'=',s['target_text'])
