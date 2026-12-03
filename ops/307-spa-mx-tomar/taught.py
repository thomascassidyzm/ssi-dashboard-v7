import json,re,sys
d=json.load(open(__import__('os').environ.get('SEEDS','seeds.json')))
legos=[]
for s in d['seeds']:
  for l in s['legos']: legos.append((s['seed_number'],l['lego_index'],l['lego_id'],l['target_text'] or ''))
legos.sort()
tok=lambda t:[w for w in re.findall(r"[\wáéíóúüñ]+",t.lower())]
def taught_before(seed,idx,include_self=True):
  v=set()
  for sn,li,lid,tt in legos:
    if (sn,li)<(seed,idx) or (include_self and (sn,li)==(seed,idx)): v.update(tok(tt))
  return v
def check(seed,idx,text):
  v=taught_before(seed,idx); return [w for w in tok(text) if w not in v]
if __name__=='__main__':
  seed=int(sys.argv[1]); idx=int(sys.argv[2])
  for t in sys.argv[3:]: print(t,'->',check(seed,idx,t) or 'OK')
