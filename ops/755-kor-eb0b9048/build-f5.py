# cs #755·AS: F5 new LEGOs (plan d/eb0b9048), each with 1 BUILD + 2 USE drafted from words taught by that seed.
import json, kor
F5 = {60: ('other words', '다른 단어들을', [('B', "I don't know other words", '다른 단어들을 몰라요'), ('U', "I still don't know other words", '아직 다른 단어들을 몰라요'), ('U', "I don't know how to say other words", '다른 단어들을 어떻게 말하는지 몰라요')]),
 61: ('that a bit more slowly', '그거 좀 더 천천히', [('B', 'could you say that again a bit more slowly?', '그거 좀 더 천천히 다시 말해 줄 수 있어요?'), ('U', 'could you say that again a bit more slowly tomorrow?', '내일 그거 좀 더 천천히 다시 말해 줄 수 있어요?'), ('U', 'could you say that again a bit more slowly now?', '지금 그거 좀 더 천천히 다시 말해 줄 수 있어요?')]),
 246: ('I hoped, but', '바랐지만', [('B', 'I hoped, but I was too busy', '바랐지만 너무 바빴어요'), ('U', 'I hoped she would help, but she was too busy', '그녀가 도와주길 바랐지만 너무 바빴어요'), ('U', 'I hoped you would help, but you were too busy', '도와주길 바랐지만 너무 바빴어요')]),
 248: ('I thought, and', '생각했고', [('B', 'I thought it was total rubbish, and', '완전 쓰레기라고 생각했고'), ('U', 'I thought the film was total rubbish and I want my money back', '그 영화는 완전 쓰레기라고 생각했고 돈을 돌려받고 싶어요'), ('U', 'I thought it was total rubbish and I want my money back', '완전 쓰레기라고 생각했고 돈을 돌려받고 싶어요')]),
 391: ('the bus', '버스', [('B', 'towards the bus', '버스 쪽으로'), ('U', 'a person walking towards the bus', '버스 쪽으로 걷고 있는 사람'), ('U', "I'm walking towards the bus", '버스 쪽으로 걷고 있어요')]),
 402: ('food', '음식을', [('B', 'if we eat food', '음식을 먹으면'), ('U', 'yes, it would be good if we stopped by somewhere and ate food', '네 어딘가에 들러서 음식을 먹으면 좋을 것 같아요'), ('U', 'it would be good if we stopped by somewhere and ate food', '어딘가에 들러서 음식을 먹으면 좋을 것 같아요')]),
 521: ("I'm worried", '걱정돼요', [('B', "I'm worried I'll forget", '잊어버릴까 봐 걱정돼요'), ('U', "I'm worried I'll forget why I had to be here", '왜 여기 있어야 했는지 잊어버릴까 봐 걱정돼요'), ('U', "I'm worried I'll forget why", '왜 잊어버릴까 봐 걱정돼요')])}
COMP = {60: [{'known': 'other', 'target': '다른'}, {'known': 'words', 'target': '단어들을'}], 61: [{'known': 'that', 'target': '그거'}, {'known': 'a bit more', 'target': '좀 더'}, {'known': 'slowly', 'target': '천천히'}]}
ops = []
for s, (k, t, rows) in F5.items():
    li = max(l['lego_index'] if 'lego_index' in l else int(l['id'][-2:]) for l in kor.SEEDS[s]['legos']) + 1
    lid = f'S{s:04d}L{li:02d}'
    ops.append({'op': 'lego.insert', 'row': {'seed_number': s, 'lego_index': li, 'known_text': k, 'target_text': t, 'type': 'M' if ' ' in t else 'A', 'components': COMP.get(s, []), 'is_new': True}})
    nb = nu = 0
    for r, kk, tt in rows:
        if r == 'B': nb += 1; pid = f'{lid}B{nb:02d}'
        else: nu += 1; pid = f'{lid}U{nu:02d}'
        bad = kor.untaught(tt, s)
        assert not [w for w in bad if w not in t.split()], (pid, bad)
        ops.append({'op': 'phrase.insert', 'row': {'id': 'kor_for_eng:' + pid, 'seed_number': s, 'lego_index': li, 'known_text': kk, 'target_text': tt, 'position': 900 + nb + nu, 'word_count': len(tt), 'lego_count': len(tt.split()), 'phrase_role': 'build' if r == 'B' else 'use', 'metadata': {'job': 'cs #755·AS', 'why': 'F5 new LEGO, plan d/eb0b9048'}}})
json.dump({'ops': ops}, open('b4.json', 'w'), ensure_ascii=False)
print(len(ops))
