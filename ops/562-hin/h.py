exec(open('lib.py').read())
def lg(l):
  x=L[l]; print('\n#',l,'new' if x['is_new'] else 'reuse',x['known_text'],'=',x['target_text'],aud(x),'| seed:',S[int(l[1:5])]['known_text'],'=',S[int(l[1:5])]['target_text'])
  for p in R[l]: print('  ',show(p).replace(l,''))
for l in 'S0058L01 S0096L01 S0106L03 S0209L02 S0222L01 S0227L02 S0264L02 S0266L01 S0135L01 S0162L01 S0070L03 S0077L04'.split(): lg(l)
def uses(w,after):
  r=[show(p) for p in D['phrases'] if w in p['target_text'] and p['seed_number']>=after and p['phrase_role']!='component']; print('\nUSE',w,after,len(r)); print('   ','\n    '.join(r[:12]))
uses('मुलाकात',217); uses('ज़रा ',261); uses('अंदाज़ा',261); uses('समझ नहीं',79); uses('हैरानी',78);uses('आश्चर्य',131)
def eng(w):
  r=[show(p) for p in D['phrases'] if re.search(r'\b'+w+r'\b',p['known_text'].lower()) and p['phrase_role']!='component']; print('\nENG',w,len(r)); print('   ','\n    '.join(r[:10]))
for w in ("wonderful","great","don't need","my father","i agree","surprised","how quickly","old man","something new","enough","i don't understand"): eng(w)
