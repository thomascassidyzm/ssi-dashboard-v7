# Kai's Watson's GO, 26 Dec 2026: takes the held rows out of ops.json -> ops-go.json + held-go.json. Run in the working dir before batch.py.
import json
CLASH={'S0058L01B03','S0209L02B01','S0259L02U02','S0266L01B02'}
def why(o):
    i=o['id']
    if i[:8] in('S0078L03','S0078L04'): return 'tense: the Hindi says "could not understand"'
    if i=='S0070L02U04': return 'the English says "her", the Hindi says "carefully"'
    if i in CLASH: return 'other LEGO, no changed Hindi word: only there to avoid two Hindi forms for one English'
O=json.load(open('ops.json'));keep=[o for o in O if not why(o)];held=[{**o,'held':why(o)} for o in O if why(o)]
json.dump(keep,open('ops-go.json','w'),ensure_ascii=False,indent=1);json.dump(held,open('held-go.json','w'),ensure_ascii=False,indent=1)
print(len(O),len(keep),len(held))
