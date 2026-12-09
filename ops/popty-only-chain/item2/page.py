# Builds lookahead.md from content.json + audio.json + the l1-profiles that set each course's order.
import json,os
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../services/course-builder/l1-profiles')
C=json.load(open('content.json')); A=json.load(open('audio.json')) if os.path.exists('audio.json') else {}
NAME={'zho':'Chinese speakers learning English (eng_v5_for_zho)','ita':'Italian speakers learning English (eng_v5_for_ita)'}
SH={'zho':'Chinese-speaker course','ita':'Italian-speaker course'}
LV={0:"Level 0 — getting through a conversation you can't follow",1:'Level 1 — daily transactions'}
info={}
for c in C:
  s=json.load(open(f'{P}/eng_for_{c}.sequence.json')); k=json.load(open(f'{P}/known/{c}.path.json')); p=json.load(open(f'{P}/eng_for_{c}.json'))
  info[c]=dict(s=s,k=k,p=p,auth={a['id']:a for a in k['authored']},pm={h['id']:h for h in p['pragmatic_map']})
def line(c,k,t,lab=''):
  ue,uk=A.get(f'eng_v5_for_{c}|target1|{t}'),A.get(f'eng_v5_for_{c}|known|{k}')
  out=f'{lab}**{t}** — {k}\n'
  pl=([f'[▶ English]({ue})'] if ue else [])+([f'[▶ {"中文" if c=="zho" else "Italiano"}]({uk})'] if uk else [])
  return out+('\n'+'\n'.join(pl)+'\n' if pl else '')
L=['# First 30 seeds, side by side: Chinese-speaker vs Italian-speaker English\n']
ov=sorted({x['t'].rstrip('.?') for x in C['zho']}&{x['t'].rstrip('.?') for x in C['ita']})
L.append(f'Both courses teach English. They share {len(ov)} of their first 30 sentences ({"; ".join(ov)}): each order comes from what that speaker needs and finds hard, not from one fixed list. Each seed shows its LEGOs, then the BUILD and USE phrases practised with each LEGO. Tap ▶ to hear the English and the learner\'s own language.\n')
L.append(f'Audio: {sum(1 for v in A.values() if v)} clips. A line with no ▶ has no clip yet.\n')
L.append('## At a glance\n')
for lv in (0,1):
  L.append(f'### {LV[lv]}\n\n| # | Chinese-speaker course | Italian-speaker course |\n|---|---|---|')
  rows={c:[f'{i+1}. {s["t"]}' for i,s in enumerate(C[c]) if info[c]['s']['order'][i][1].startswith(f'L{lv}.')] for c in C}
  for j in range(max(map(len,rows.values()))):
    L.append(f'| {j+1} | {rows["zho"][j] if j<len(rows["zho"]) else ""} | {rows["ita"][j] if j<len(rows["ita"]) else ""} |')
  L.append('')
L.append('## Why each course starts where it does\n')
for c in C:
  I=info[c]; cl=sorted(I['s']['cliffs'].items(),key=lambda x:x[1])
  L.append(f'### {SH[c]}\n')
  L.append('**Where the hard grammar first appears:** '+', '.join(f'{k.replace("_"," ")} at seed {v}' for k,v in cl)+'.\n')
  for k,v in cl:
    n=I['p']['cliffs'].get(k,{}).get('note')
    if n: L.append(f'- **{k.replace("_"," ")}:** {n}')
  L.append('')
  for lv in ('0','1'): L.append(f'**Level {lv} size:** {I["k"]["size_reasons"][lv]}\n')
  L.append('**Hardest things for this speaker:**\n')
  for h in I['p']['understanding_hazards'][:4]: L.append(f'- **{h["label"]}:** {h["why"]}')
  L.append('')
for lv in (0,1):
  L.append(f'## {LV[lv]}\n')
  for c in C:
    I=info[c]; L.append(f'### {NAME[c]}\n')
    for i,s in enumerate(C[c]):
      o=I['s']['order'][i]
      if not o[1].startswith(f'L{lv}.'): continue
      a=I['auth'].get(o[1],{})
      L.append(f'#### Seed {s["n"]}: {s["t"]}\n'); L.append(line(c,s['k'],s['t']))
      why=[a.get('why','')]+[f'Habit: {I["pm"][h]["why"]}' for h in a.get('habits',[]) if h in I['pm']]
      ex=o[4]
      if ex[2]!='-': why.append(f'First {ex[2].replace("_"," ")} in the course.' if I['s']['cliffs'].get(ex[2])==s['n'] else f'Practises {ex[2].replace("_"," ")}.')
      if ex[1]!='-': why.append('Sound work: '+ex[1].replace('+',', ').replace('_',' ')+'.')
      L.append('*Why here:* '+' '.join(w for w in why if w)+'\n')
      for l in s['legos']:
        L.append(f'**LEGO {l["id"][-3:]}** ({"new" if l["new"] else "reused"})\n'); L.append(line(c,l['k'],l['t']))
        for r,lab in (('B','BUILD'),('U','USE')):
          ph=[p for p in l['ph'] if p['r']==r]
          if ph:
            L.append(f'*{lab}*\n')
            for p in ph: L.append(line(c,p['k'],p['t'],'- '))
      L.append('---\n')
open('lookahead.md','w').write('\n'.join(L)); print('ok',len(A))
