# f2k: rows in seeds 301-668 still carrying a re-cut LEGO's old form, swapped to the new form.
# Infinitive खेलना/परखना and पिछली बार are correct Hindi in their rows and are left (reported).
import json,sys
SUBS=[('उसके बारे में','इस बारे में'),('ख़त्म होने के बाद','ख़त्म करने के बाद'),('और अधिक','और ज़्यादा'),('केवल','बस'),('ढूंढ','ढूँढ')]
d=json.load(open(sys.argv[1])); ops=[]
for s in d:
  if s['seed_number']<301: continue
  for l in s['legos']:
    for p in l['phrases']:
      t=p['target_text']; n=t
      for a,b in SUBS: n=n.replace(a,b)
      if n!=t and l['lego_id'] not in ('S0444L02','S0563L02'):  # own LEGOs say और अधिक: not knock-on
        ops.append({'op':'phrase.update','phrase_id':p['id'],'set':{'target_text':n},'expect':{'known_text':p['known_text'],'target_text':t}})
print(len(ops))
for i in range(0,len(ops),25):
  json.dump({'ops':ops[i:i+25]},open(f'ops/792-hin-f2/f2k-{i//25+1}.json','w'),ensure_ascii=False,indent=1)
