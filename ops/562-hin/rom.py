exec(open('lib.py').read())
import collections,re
C=collections.defaultdict(collections.Counter);bad=0;none=0
for p in D['phrases']+D['legos']+D['seeds']:
  r=p.get('target_text_roman')
  if not r: none+=1; continue
  a=re.sub(r'[।?!,.]','',p['target_text']).split(); b=re.sub(r'[|।?!,.]','',r).split()
  if len(a)!=len(b): bad+=1; continue
  for x,y in zip(a,b): C[x][y]+=1
def rom(t):
  o=[]
  for w in t.split():
    k=re.sub(r'[।?!,.]','',w); e='?' if w.endswith('?') else ',' if w.endswith(',') else ''
    o.append((C[k].most_common(1)[0][0] if C[k] else '<<'+k+'>>')+e)
  return ' '.join(o)
if __name__=='__main__':
  print(bad,none,len(C)); print(rom('मुझे हैरानी है कि मैं कितनी जल्दी समझने लगा हूँ।'))
  for p in D['phrases'][:3]+D['phrases'][900:903]+[x for x in D['phrases'] if x['target_text'].endswith('?')][:2]: print(p['target_text'],'|',p['target_text_roman'])
  print(D['seeds'][0].get('target_text_roman'))
