# cs #755·AS link 1: builds the kor_for_eng d/eb0b9048 text batch (F1,F2,F3,F5-grow,F6,F8). Expects come from the 7 Dec dump; the door's dry run is the live check.
import json, sys
sys.path.insert(0, '.')
import kor
P = lambda i: kor.PH[i]
ops, held = [], []
def exp(i): p = P(i); return {'known_text': p['known'], 'target_text': p['target']}
def upd(i, fam, **s): ops.append({'op': 'phrase.update', 'phrase_id': 'kor_for_eng:' + i, 'set': s, 'expect': exp(i), '_fam': fam})
def dele(i, fam): ops.append({'op': 'phrase.delete', 'phrase_id': 'kor_for_eng:' + i, 'expect': exp(i), '_fam': fam})
def lupd(l, fam, **s):
    L = kor.LEGOS[l]; ops.append({'op': 'lego.update', 'lego_id': 'kor_for_eng:' + l, 'set': s, 'expect': {'known_text': L['known'], 'target_text': L['target']}, '_fam': fam})
# F1
for i in ['S0033L01B02','S0033L01U01','S0040L02U03','S0068L01B02','S0068L01U01','S0068L01U02','S0068L01U03','S0079L01U01','S0079L01U02','S0079L02U01','S0082L02U01','S0113L01B02','S0113L01U02','S0113L01U03','S0119L01B02','S0119L01U01','S0119L01U02','S0119L01U07','S0119L02U01']:
    dele(i, 'F1')
upd('S0113L01U01', 'F1', known_text="why can't I remember now what you said?", target_text='왜 지금 뭐라고 했는지 기억하지 못해요?')
# F2
touched = set(json.load(open('touched-since-7dec.json')))
k7 = set(l.split('\t')[0][:8] for l in open('k7-rows.tsv') if 'basket rebuild' in l)
eng = {'S0579L02U08', 'S0579L02U12', 'S0587L02U09'}
for h in kor.hits['qmark_mismatch']:
    i = h['id'].replace('kor_for_eng:', '') if isinstance(h, dict) else h.replace('kor_for_eng:', '')
    if i in touched or i[:8] in k7 or i in ('S0584L01U06', 'S0627L01U07'):
        held.append({'id': i, 'fam': 'F2', 'why': 'touched since 7 Dec / K7 basket / garbled / F6 reword'}); continue
    p = P(i)
    if i in eng: upd(i, 'F2', known_text=p['known'].rstrip() + '?')
    else: upd(i, 'F2', target_text=p['target'].rstrip() + '?')
# F3
lupd('S0320L02', 'F3', known_text='TV', target_text='TV를')
upd('S0323L03U11', 'F3', known_text=P('S0323L03U11')['known'].replace('tV', 'TV'), target_text=P('S0323L03U11')['target'].replace('tV', 'TV'))
for i in ['S0612L03B06', 'S0612L03U12']:
    upd(i, 'F3', known_text=P(i)['known'].replace('tv', 'TV').replace('tV', 'TV'), target_text=P(i)['target'].replace('tV', 'TV'))
upd('S0320L04U06', 'F3', known_text=P('S0320L04U06')['known'].replace('tv', 'TV'))
# F5 grow (non-structural)
lupd('S0311L04', 'F5', target_text='믿을 수 없었어요')
dele('S0311L04B01', 'F5')
# F6
dele('S0211L01U10', 'F6')
R6 = {'S0327L03B06': ("do you think you need to consider the problem", '그 문제를 생각해 봐야 한다고 생각해요'),
 'S0405L02U09': ("I didn't ask whether we need to consider the problem", '그 문제를 생각해 봐야 하는지 물어보지 않았어요'),
 'S0405L03U08': ("if we stop by somewhere and eat, should we consider the problem?", '어딘가에 들러서 먹으면 그 문제를 생각해 봐야 할까요?'),
 'S0379L02B02': ('traveled to Africa', '아프리카에 여행 갔어요'), 'S0379L02B03': ('went to Africa', '아프리카에 갔어요'),
 'S0401L03B04': ('going would be better', '가는 게 나을 거예요'), 'S0401L03U07': ('going to africa alone would be better', '아프리카에 혼자 가는 게 나을 거예요'),
 'S0401L03U08': ('going is important but going alone would be better', '가는 게 중요해요 하지만 혼자 가는 게 나을 거예요'),
 'S0401L03U09': ('going on wednesday to see a person I know would be better', '수요일에 아는 사람을 보러 가는 게 나을 거예요'),
 'S0183L01U06': ("I'm afraid I haven't seen them yet", '안타깝지만 아직 못 봤어요'), 'S0119L02U10': ('you need to change before you leave', '떠나기 전에 바꿔야 해요'),
 'S0161L02U09': ('you need to work hard on Sunday morning', '일요일 아침에 열심히 해야 해요'), 'S0086L01B02': ("unfortunately I can't", '안타깝게도 못 해요'),
 'S0097L01U03': ('yes I can', '네 할 수 있어요'), 'S0419L02U07': ('I was hoping you would like tomatoes', '토마토를 좋아하길 바랐어요'),
 'S0556L03B07': ('they play music late at night', '밤늦게 음악을 틀어요'), 'S0586L05U12': ('what do the children want?', '아이들이 뭘 원해요?'),
 'S0627L01U07': ('is the coffee very special?', '커피가 아주 특별해요?'), 'S0628L01U09': ('do the children still like tea?', '아이들이 아직도 차를 좋아해요?')}
for i, (k, t) in R6.items(): upd(i, 'F6', known_text=k, target_text=t)
for i in ['S0379L02U03', 'S0379L02U04', 'S0379L02U05']: upd(i, 'F6', target_text=P(i)['target'].replace('여행을 갔어요', '여행 갔어요'))
held.append({'id': 'S0322L03B07', 'fam': 'F6', 'why': 'S0322L03 basket held by plan'})
# F8
lupd('S0526L01', 'F8', known_text="won't be able to")
lupd('S0351L02', 'F8', known_text='leave behind')
lupd('S0454L01', 'F8', known_text='to hang out')
lupd('S0183L01', 'F8', known_text="I'm afraid")
upd('S0135L01U08', 'F8', known_text="no, I'm not sure")
upd('S0431L01U01', 'F8', known_text="we're not ready yet", target_text='우리는 아직 준비 안 됐어요')
json.dump(ops, open('batch-all.json', 'w'), ensure_ascii=False, indent=1)
json.dump(held, open('held-build.json', 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(ops), Counter(o['_fam'] for o in ops), 'held', len(held))
