#!/usr/bin/env python3
"""cs #219 — turn the ita_for_zho fix plan (d/6089c312) + a LIVE read of the course into edit-door ops.

Reads only files: a live dump from Popty's GET /api/production/ita_for_zho/seeds (argv[1]) and the plan's
text (plan-d6089c312.txt beside this file). Touches no database. Emits, beside this file:
  precheck.json      every planned item, what the plan expected, what live had, and HOLD reasons
  clips-needed.json  (role, text) pairs whose clips the ops link (resolved by the render door, library first)
  f<N>-ops.json      the ops per family, audio ids as "@AUDIO:<role>:<text>" placeholders
Usage: build_ops.py <live.json> [audio-map.json]   (with an audio map, placeholders are resolved -> f<N>-ops.resolved.json)
"""
import json, re, sys, os

HERE = os.path.dirname(os.path.abspath(__file__))
C = 'ita_for_zho'
live = json.load(open(sys.argv[1]))
amap = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else None
plan = open(os.path.join(HERE, 'plan-d6089c312.txt')).read()

S = {s['seed_number']: s for s in live['seeds']}
L = {l['lego_id']: l for s in live['seeds'] for l in s['legos']}
P = {p['id'].split(':', 1)[1]: p for l in L.values() for p in l['basket_phrases']}
gone = set()          # phrase ids planned for deletion (any family so far)
lego_now = {lid: (l['known_text'], l['target_text']) for lid, l in L.items()}
holds, notes, clips = [], [], set()
fam = {n: [] for n in range(1, 6)}
inserted = {}         # lego_id -> list of inserted short ids
seed_rows_added = set()
post_target = {}      # short id -> target text after this plan (updates + inserts)


def norm_it(s):
    s = s.lower().replace('’', "'")
    s = re.sub(r"[.,?!;:¿¡]", " ", s)
    return ' ' + re.sub(r'\s+', ' ', s).strip() + ' '


def norm_zh(s):
    return re.sub(r"[\s。，？！；：、.,?!;:]", "", s)


def A(role, text):
    clips.add((role, text))
    return f'@AUDIO:{role}:{text}'


def pid(short):
    return f'{C}:{short}'


def hold(fam_n, item, why, live_val=None, expected=None):
    holds.append({'family': fam_n, 'item': item, 'why': why, 'live': live_val, 'expected': expected})


def lid_of(short):
    return short[:8]


def phrase_text_update(f, short, new_known=None, new_target=None, expect_known=None, expect_target=None, audio_from_lego=None):
    """Text change + re-link of the changed side(s). audio_from_lego: link the LEGO's (new) clips instead."""
    p = P.get(short)
    if p is None or short in gone:
        hold(f, short, 'row not found live'); return False
    if expect_known is not None and p['known_text'] != expect_known:
        hold(f, short, 'known text drifted from plan', p['known_text'], expect_known); return False
    if expect_target is not None and p['target_text'] != expect_target:
        hold(f, short, 'target text drifted from plan', p['target_text'], expect_target); return False
    st, ex = {}, {'known_text': p['known_text'], 'target_text': p['target_text']}
    if new_known is not None and new_known != p['known_text']: st['known_text'] = new_known
    if new_target is not None and new_target != p['target_text']: st['target_text'] = new_target
    if not st: return True
    post_target[short] = st.get('target_text', p['target_text'])
    fam[f].append({'op': 'phrase.update', 'phrase_id': pid(short), 'set': st, 'expect': ex})
    k = st.get('known_text', p['known_text']); t = st.get('target_text', p['target_text'])
    if 'known_text' in st:
        fam[f].append({'op': 'audio.link', 'target': 'phrase', 'phrase_id': pid(short), 'slot': 'known', 'audio_id': A('known', audio_from_lego[0] if audio_from_lego else k)})
    if 'target_text' in st:
        for r in ('target1', 'target2'):
            fam[f].append({'op': 'audio.link', 'target': 'phrase', 'phrase_id': pid(short), 'slot': r, 'audio_id': A(r, audio_from_lego[1] if audio_from_lego else t)})
    return True


def phrase_delete(f, short, why, must_match=None):
    p = P.get(short)
    if p is None:
        hold(f, short, 'delete: row not found live'); return False
    if short in gone: return True
    if must_match and not must_match(p):
        hold(f, short, 'delete: live row no longer matches the plan\'s reason (' + why + ')', p['target_text']); return False
    gone.add(short)
    fam[f].append({'op': 'phrase.delete', 'phrase_id': pid(short), 'expect': {'known_text': p['known_text'], 'target_text': p['target_text']}, '_why': why})
    return True


def lego_update(f, lid, new_k, new_t, exp_k, exp_t, extra=None):
    l = L[lid]
    if (l['known_text'], l['target_text']) != (exp_k, exp_t):
        hold(f, lid, 'LEGO drifted from plan', [l['known_text'], l['target_text']], [exp_k, exp_t]); return False
    st = {}
    if new_k != exp_k: st['known_text'] = new_k
    if new_t != exp_t: st['target_text'] = new_t
    if extra: st.update(extra)
    fam[f].append({'op': 'lego.update', 'lego_id': lid, 'set': st, 'expect': {'known_text': exp_k, 'target_text': exp_t}})
    if new_k != exp_k:
        fam[f].append({'op': 'audio.link', 'target': 'lego', 'lego_id': lid, 'slot': 'known', 'audio_id': A('known', new_k)})
    if new_t != exp_t:
        for r in ('target1', 'target2'):
            fam[f].append({'op': 'audio.link', 'target': 'lego', 'lego_id': lid, 'slot': r, 'audio_id': A(r, new_t)})
    lego_now[lid] = (new_k, new_t)
    return True


def next_id(lid, letter):
    used = [int(s[9:]) for s in P if s.startswith(lid + letter)] + [int(s[9:]) for s in inserted.get(lid, []) if s[8] == letter]
    return f'{lid}{letter}{(max(used) + 1 if used else 1):02d}'


def next_pos(lid):
    ps = [P[s]['position'] or 0 for s in P if s.startswith(lid)]
    ps += [0] * 0
    return max(ps + [0]) + 1 + len(inserted.get(lid, []))


def phrase_insert(f, lid, role, known, target, audio, why, short=None):
    l = L[lid]
    short = short or next_id(lid, 'B' if role == 'build' else 'U')
    row = {'id': pid(short), 'seed_number': l['seed_number'], 'lego_index': l['lego_index'], 'position': next_pos(lid),
           'known_text': known, 'target_text': target, 'phrase_role': role, 'word_count': len(target),
           'lego_count': 1, 'metadata': {'format': 'build_use', 'source': 'cs-219-ita-for-zho-fix', 'why': why},
           'status': 'draft', 'connected_lego_ids': [], 'lego_position': 'middle', 'introduce': False,
           'known_audio_id': audio[0], 'target1_audio_id': audio[1], 'target2_audio_id': audio[2]}
    inserted.setdefault(lid, []).append(short)
    post_target[short] = target
    fam[f].append({'op': 'phrase.insert', 'row': row, '_why': why})
    return short


def lego_audio(lid):
    """The clips the LEGO will carry after its update (placeholders for changed sides)."""
    l = L[lid]; k, t = lego_now[lid]
    return (A('known', k) if k != l['known_text'] else l['known_audio_id'],
            A('target1', t) if t != l['target_text'] else l['target1_audio_id'],
            A('target2', t) if t != l['target_text'] else l['target2_audio_id'])


def is_echo(p, k, t):
    return norm_zh(p['known_text']) == norm_zh(k) and norm_it(p['target_text']) == norm_it(t)


def rows_of(lid, roles=('build', 'use')):
    return [s for s in sorted(P) if s.startswith(lid) and P[s]['phrase_role'] in roles and s not in gone]


def ensure_not_empty(f, lid, why):
    left = rows_of(lid) + [s for s in inserted.get(lid, [])]
    k, t = lego_now[lid]
    beyond = [x for x in left if norm_it(post_target.get(x, P[x]['target_text'] if x in P else '')) != norm_it(t)]
    if not beyond:
        if not left:
            phrase_insert(f, lid, 'build', k, t, lego_audio(lid), why)
        # The DB's debut guard (20260930_debut_practice_guard.sql) wants one BUILD/USE row BEYOND the bare LEGO, so the
        # seed's own sentence goes in too (P26 pattern, the seed's own clips, 0 chars) when it carries the new target.
        sd = S[L[lid]['seed_number']]
        if norm_it(t) in norm_it(sd['target_text']):
            phrase_insert(f, lid, 'use', sd['known_text'], sd['target_text'], (sd['known_audio_id'], sd['target1_audio_id'], sd['target2_audio_id']), f'seed {sd["seed_number"]} sentence: debut guard needs a row beyond the echo')
            seed_rows_added.add(sd['seed_number'])
            notes.append(f'{lid}: every row was deleted, so an echo BUILD row {k} = {t} (LEGO clips) and seed {sd["seed_number"]}\'s own sentence as USE (seed clips) were added')
        else:
            hold(f, lid, 'emptied and its seed sentence does not carry the new target: debut guard would refuse')


def section(start, end):
    i = plan.index(start); j = plan.index(end, i + len(start)) if end else len(plan)
    return plan[i + len(start):j]


def pairs(sec):
    """'ID text; ID text; ...' -> [(id, text)]"""
    out = []
    for part in sec.split(';'):
        m = re.match(r'\s*(\S+)\s+(.+?)\s*$', part.strip())
        if m: out.append((m.group(1), m.group(2)))
    return out


# ───────────────────────── F1 voglio ─────────────────────────
# F1a. LIVE DRIFT: S0001L01 already exists (想 = voglio, is_new, since 2026-05-12) with an EMPTY basket — the plan's
# dump skipped phrase-less LEGOs. So the "new LEGO" becomes: re-gloss it to the plan's 我想 = voglio and give it its basket.
lego_update(1, 'S0001L01', '我想', 'voglio', '想', 'voglio')
la = lego_audio('S0001L01')
phrase_insert(1, 'S0001L01', 'build', '我想', 'voglio', la, 'F1a echo of the LEGO', 'S0001L01B01')
for src, sid in (('S0001L02U01', 'S0001L01B02'), ('S0001L03U01', 'S0001L01B03')):
    p = P[src]
    phrase_insert(1, 'S0001L01', 'build', p['known_text'], p['target_text'], (p['known_audio_id'], p['target1_audio_id'], p['target2_audio_id']), f'F1a copy of {src} with its clips', sid)
# seed 1's sentence is already a played USE row (S0001L05U02), so no second copy is added.

lego_update(1, 'S0025L03', '我要走', 'io debba andare', '要走', 'debba andare',
            extra={'components': [{'known': '我', 'target': 'io'}, {'known': '要', 'target': 'debba', 'introduce': False}, {'known': '走', 'target': 'andare'}]})
phrase_text_update(1, 'S0025L03B01', '我要走', 'io debba andare', '要走', 'debba andare', audio_from_lego=('我要走', 'io debba andare'))

# HELD at apply (cs #219): the render door could not make "leggere il mio libro" (GENDER_PREP_MISSING, 4 tries), so the
# S0180L01 re-cut waits; its two non-filler vorrei rows B02/B03 stay so the LEGO is not emptied. Set HOLD_S0180L01=False to finish.
HOLD_S0180L01 = os.environ.get('HOLD_S0180L01', '1') == '1'
if HOLD_S0180L01:
    hold(1, 'S0180L01', 'render door could not make "leggere il mio libro" (GENDER_PREP_MISSING, expansion model failed, 4 tries): re-cut, B02/B03 deletes and seed 180 sentence row wait for a later run')
else:
    lego_update(1, 'S0180L01', '看我的书', 'leggere il mio libro', '我想', 'vorrei')
for s in [s for s in sorted(P) if ' vorrei ' in norm_it(P[s]['target_text'])]:
    if HOLD_S0180L01 and s in ('S0180L01B02', 'S0180L01B03'): continue
    phrase_delete(1, s, 'F1a vorrei is in no seed (K15)')
if not HOLD_S0180L01: ensure_not_empty(1, 'S0180L01', 'F1a echo: S0180L01 lost every vorrei row')

lego_update(1, 'S0295L02', '没说我想', 'non ho detto che volevo', '我想要', 'volevo')
phrase_text_update(1, 'S0295L02B01', '没说我想', 'non ho detto che volevo', '我想要', 'volevo', audio_from_lego=('没说我想', 'non ho detto che volevo'))
for s in ('S0295L02B02', 'S0295L02B04', 'S0295L02U01', 'S0295L02U04', 'S0295L02U05'):
    phrase_delete(1, s, 'F1a does not contain non ho detto che volevo')

# F1b 我想 -> 我很想 (Q1 yes). The LEGO row (uuid in the plan) is S0011L01.
f1b = pairs(section('F1b 我想→我很想 (Chinese only, re-link Italian):', 'F1c add 本来:'))
for key, new in f1b:
    old = new.replace('我很想', '我想').replace('我不太想', '我不想')
    if key.startswith('81c9d125'):
        lego_update(1, 'S0011L01', new, 'mi piacerebbe', old, 'mi piacerebbe'); continue
    phrase_text_update(1, key, new_known=new, expect_known=old)
seed_new = {11: '我很想在你说完以后能说。', 12: '我不太想猜明天会发生什么。'}
for n in (92, 110, 170, 180):
    seed_new[n] = S[n]['known_text'].replace('我想', '我很想', 1)
for n, new in seed_new.items():
    old = new.replace('我很想', '我想').replace('我不太想', '我不想')
    s = S[n]
    if s['known_text'] != old:
        hold(1, f'seed {n}', 'seed known text drifted', s['known_text'], old); continue
    fam[1].append({'op': 'seed.update', 'seed_number': n, 'set': {'known_text': new}, 'expect': {'known_text': old}})
    fam[1].append({'op': 'audio.link', 'target': 'seed', 'seed_number': n, 'slot': 'known', 'audio_id': A('known', new)})

for key, new in pairs(section('F1c add 本来:', 'F1d 我想要知道:')):
    old = new.replace('我本来想', '我想')
    phrase_text_update(1, key, new_known=new, expect_known=old)
for key, new in pairs(section('F1d 我想要知道:', '  Go ahead')):
    old = new.replace('我想要知道', '我想知道').replace('我本来想', '我想')
    if key in [k for k, _ in pairs(section('F1c add 本来:', 'F1d 我想要知道:'))]:
        hold(1, key, 'listed in both F1c and F1d'); continue
    # S0057L03U03 takes both edits (想要知道 + 本来).
    phrase_text_update(1, key, new_known=new, expect_known=old)

# ───────────────────────── F2 filler deletes ─────────────────────────
F2_TAILS = ('questo è molto bene', 'sta andando molto bene', 'penso che sia possibile', 'sono molto felice')
f2a = re.findall(r'S\d{4}L\d{2}[BUC]\d{2}', section('F2a delete (K16):', 'F2b delete (Q2):'))
f2b = re.findall(r'S\d{4}L\d{2}[BUC]\d{2}', section('F2b delete (Q2):', 'F1b 我想→我很想'))
assert len(f2a) == 76 and len(f2b) == 207, (len(f2a), len(f2b))
for s in f2a + f2b:
    phrase_delete(2, s, 'F2a K16 broken Italian tail' if s in f2a else 'F2b Q2 filler tail',
                  must_match=lambda p: any(t in p['target_text'] for t in F2_TAILS))

# ───────────────────────── F3 + F4 LEGO re-glosses ─────────────────────────
F34 = {  # lego: (family, old_k, old_t, new_k, new_t)
    'S0001L03': (3, '中文', 'italiano', '意大利语', 'italiano'),
    'S0033L02': (3, '意大利语', "l'italiano", '学意大利语', "imparando l'italiano"),
    'S0156L01': (3, '去', 'ristorante', '去饭店', 'andare al ristorante'),
    'S0263L01': (3, '谁', 'intendi', '你指的是', 'intendi'),
    'S0146L04': (3, '好像', 'sistemarlo', '修它', 'sistemarlo'),
    'S0146L03': (3, '找过', 'cercato', '我们试着', 'abbiamo cercato di'),
    'S0260L01': (3, '一点', 'minima', '一点都不知道', 'non ho la minima idea'),
    'S0114L01': (3, '好像', 'stessi', '我觉得好像', 'mi sento come se stessi'),
    'S0128L02': (3, '你像', 'conoscevo', '以前认识的', 'che conoscevo'),
    'S0175L01': (3, '星期天早上', 'fare', '星期天早上', 'domenica mattina'),
    'S0099L02': (3, '不行', 'funziona', '不行', 'non funziona'),
    'S0105L02': (3, '不知道', 'sapeva', '他不知道', 'non sapeva'),
    'S0075L01': (3, '你', 'hai', '你还有', 'hai ancora'),
    'S0086L02': (3, '了', 'non era possibile', '不可能', 'non era possibile'),
    'S0119L01': (3, '你走', 'prima', '你走之前', 'prima che tu vada'),
    'S0143L02': (3, '的方式', 'cui', '我们说的', 'di cui stavamo parlando'),
    'S0149L03': (3, '我希望你', 'finisca', '你会做完', 'che tu finisca'),
    'S0153L03': (3, '方式', 'nello', '一样的方式', 'nello stesso modo'),
    'S0160L02': (3, '这个', 'si dice', '怎么说', 'come si dice'),
    'S0176L04': (3, '明年', "l'anno", '明年', "l'anno prossimo"),
    'S0178L01': (3, '虽然', 'anche', '虽然', 'anche se'),
    'S0160L01': (4, '汉语。', 'cinese', '这个词', 'questa parola'),
    'S0147L03': (4, '我以前是', 'ero', '对我很好', 'è stata molto gentile'),
    'S0182L01': (4, '我的东西', 'le mie cose', '我的钥匙', 'le mie chiavi'),
    'S0183L01': (4, '我担心', 'temo', '我恐怕', 'mi dispiace'),
    'S0183L02': (4, '看到她们了', 'averle viste', '没看到', 'non le ho viste'),
    'S0201L01': (4, '发生', 'succederà', '会发生什么', 'cosa sarebbe successo'),
}
PLAN_DELETES = {  # rows the plan names for deletion (beyond the containment rule)
    'S0260L01': ['S0260L01B01', 'S0260L01B02', 'S0260L01U03', 'S0260L01U04'],
    'S0114L01': ['S0114L01B01', 'S0114L01B02', 'S0114L01B03'],
    'S0175L01': ['S0175L01B01', 'S0175L01B02', 'S0175L01U02', 'S0175L01U04', 'S0175L01U05'],
    'S0128L02': ['S0128L02U02'],
    'S0160L02': ['S0160L02B01', 'S0160L02B02', 'S0160L02B03', 'S0160L02U01', 'S0160L02U02', 'S0160L02U03', 'S0160L02U04', 'S0160L02U05', 'S0160L02C01', 'S0160L02C02'],
}
TYPE_A = {'S0160L02', 'S0183L02'}   # M LEGOs whose old components no longer tile the new chunk
for lid, (f, ok, ot, nk, nt) in F34.items():
    extra = {'type': 'A', 'components': None} if lid in TYPE_A else None
    if not lego_update(f, lid, nk, nt, ok, ot, extra):
        continue
    if lid in TYPE_A:
        for s in rows_of(lid, ('component',)):
            phrase_delete(f, s, f'{lid} is now one chunk; its old components no longer tile it')
    for s in PLAN_DELETES.get(lid, []):
        phrase_delete(f, s, f'plan names it for deletion under {lid}')
    if lid == 'S0146L03':  # move S0146L04B02 under it as BUILD
        src = P['S0146L04B02']
        for s in rows_of(lid):
            phrase_delete(f, s, '找过 row: 找过 means looked for, the seed means tried')
        phrase_insert(f, lid, 'build', src['known_text'], src['target_text'], (src['known_audio_id'], src['target1_audio_id'], src['target2_audio_id']), 'moved from S0146L04B02 (plan F3)')
        phrase_delete(f, 'S0146L04B02', 'moved under S0146L03')
    if nt != ot:  # containment rule (P25): rows must carry the LEGO's new target; an echo of the old LEGO takes the new text
        for s in rows_of(lid):
            p = P[s]
            if norm_it(nt) in norm_it(p['target_text']):
                continue
            if is_echo(p, ok, ot) and s not in PLAN_DELETES.get(lid, []):
                phrase_text_update(f, s, nk, nt, p['known_text'], p['target_text'], audio_from_lego=(nk, nt))
            else:
                phrase_delete(f, s, f'no longer contains its LEGO {nt} (P25)')
    elif nk != ok:  # Chinese-only change: an exact echo takes the new Chinese
        for s in rows_of(lid):
            if is_echo(P[s], ok, ot):
                phrase_text_update(f, s, new_known=nk, expect_known=P[s]['known_text'], audio_from_lego=(nk, nt))
    ensure_not_empty(f, lid, f'echo of {lid} after its rows went')

# Seed 34: the Chinese is the wrong side.
s34_new = '当有其他人的时候，他不想安静。'
if S[34]['known_text'] == '我觉得我知道你的意思。':
    fam[4].append({'op': 'seed.update', 'seed_number': 34, 'set': {'known_text': s34_new}, 'expect': {'known_text': '我觉得我知道你的意思。'}})
    fam[4].append({'op': 'audio.link', 'target': 'seed', 'seed_number': 34, 'slot': 'known', 'audio_id': A('known', s34_new)})
    for s in [s for s in P if norm_it(P[s]['target_text']) == norm_it(S[34]['target_text']) and s not in gone]:
        phrase_text_update(4, s, new_known=s34_new, expect_known=P[s]['known_text'])
else:
    hold(4, 'seed 34', 'seed 34 Chinese drifted', S[34]['known_text'], '我觉得我知道你的意思。')

# ───────────────────────── F5 seed sentences ─────────────────────────
seed_known_after = {n: S[n]['known_text'] for n in S}
seed_known_after.update(seed_new); seed_known_after[34] = s34_new
played_targets = set()
for s, p in P.items():
    if s in gone or p['phrase_role'] != 'use' or not L[lid_of(s)]['is_new']: continue
    played_targets.add(norm_it(p['target_text']))
for lid, shorts in inserted.items():
    pass  # inserted rows are BUILD; seed sentences are USE
F5_OWN = [39, 43, 63, 64, 65, 122, 147, 149, 157, 180, 182, 183, 185, 187, 192, 193, 199, 201, 202, 205, 209, 210, 212, 218, 228, 237, 254, 255, 262, 272, 279, 286]
F5_MAP = {67: 'S0021L01', 81: 'S0079L01', 93: 'S0001L05', 96: 'S0088L02', 207: 'S0089L01', 239: 'S0181L03', 245: 'S0218L01', 250: 'S0098L02'}
f5_rows = []
for n in F5_OWN + list(F5_MAP):
    s = S.get(n)
    if not s: hold(5, f'seed {n}', 'seed not found'); continue
    if n in seed_rows_added:
        notes.append(f'seed {n}: sentence already added by F3/F4 under its re-glossed LEGO'); continue
    if norm_it(s['target_text']) in played_targets:
        notes.append(f'seed {n}: sentence already a played USE row live — nothing added'); continue
    if not (s['known_audio_id'] and s['target1_audio_id'] and s['target2_audio_id']):
        hold(5, f'seed {n}', 'seed lacks a clip'); continue
    if n in F5_MAP:
        home = F5_MAP[n]; why = 'P26 nearest earlier new LEGO (plan F5)'
        if not L[home]['is_new'] or norm_it(lego_now[home][1]) not in norm_it(s['target_text']):
            hold(5, f'seed {n}', f'mapped home {home} is not new or its target is not in the sentence', lego_now[home]); continue
    else:
        cands = sorted([l for l in s['legos'] if l['is_new'] and norm_it(lego_now[l['lego_id']][1]) in norm_it(s['target_text'])], key=lambda l: -l['lego_index'])
        if not cands:
            hold(5, f'seed {n}', 'no new LEGO of the seed has its target inside the sentence', [(l['lego_id'], lego_now[l['lego_id']]) for l in s['legos']]); continue
        home = cands[0]['lego_id']; why = 'P26 seed\'s own last new LEGO it contains'
    known = seed_known_after[n]
    kaudio = A('known', known) if known != s['known_text'] else s['known_audio_id']
    short = phrase_insert(5, home, 'use', known, s['target_text'], (kaudio, s['target1_audio_id'], s['target2_audio_id']), f'seed {n} sentence ({why})')
    f5_rows.append({'seed': n, 'row': short, 'home': home, 'home_lego': lego_now[home], 'why': why})
for n in (174, 265):
    notes.append(f'seed {n}: listed, no home (P26) — {S[n]["known_text"]} / {S[n]["target_text"]}')
for n in (188, 189, 244, 282):
    if n in S:
        notes.append(f'seed {n}: EXISTS live (plan thought it did not); all its LEGOs are not-new and basket-less, so its sentence is never said — listed, not touched: {S[n]["known_text"]} / {S[n]["target_text"]}')

# ───────────────────────── floor check (P10 HARD: no new LEGO with 0 BUILD + 0 USE) ─────────────────────────
floor = []
for lid, l in L.items():
    if not l['is_new']: continue
    before = [s for s in P if s.startswith(lid) and P[s]['phrase_role'] in ('build', 'use')]
    after = [s for s in before if s not in gone] + inserted.get(lid, [])
    use_after = [s for s in after if (P[s]['phrase_role'] if s in P else ('use' if s[8] == 'U' else 'build')) == 'use']
    if before and not after: floor.append({'lego': lid, 'empty': True})
    elif len(use_after) < 2 and len([s for s in before if P[s]['phrase_role'] == 'use']) >= 2:
        floor.append({'lego': lid, 'use_after': len(use_after), 'soft': True})
assert not [x for x in floor if x.get('empty')], floor

out = {'holds': holds, 'notes': notes, 'f5_rows': f5_rows, 'floor_soft_below_2_use': [x['lego'] for x in floor if x.get('soft')],
       'counts': {f'f{n}': {k: sum(1 for o in fam[n] if o['op'] == k) for k in sorted({o['op'] for o in fam[n]})} for n in fam}}
json.dump(out, open(os.path.join(HERE, 'precheck.json'), 'w'), ensure_ascii=False, indent=1)
json.dump(sorted(clips), open(os.path.join(HERE, 'clips-needed.json'), 'w'), ensure_ascii=False, indent=1)


def resolve(v):
    if isinstance(v, str) and v.startswith('@AUDIO:'):
        _, role, text = v.split(':', 2)
        return amap[f'{role}|{text}']
    if isinstance(v, dict): return {k: resolve(x) for k, x in v.items()}
    if isinstance(v, list): return [resolve(x) for x in v]
    return v


for n, ops in fam.items():
    clean = [{k: v for k, v in o.items() if not k.startswith('_')} for o in ops]
    json.dump(ops, open(os.path.join(HERE, f'f{n}-ops.json'), 'w'), ensure_ascii=False, indent=1)
    if amap is not None:
        json.dump(resolve(clean), open(os.path.join(HERE, f'f{n}-ops.resolved.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps({'holds': len(holds), 'clips': len(clips), **out['counts']}, ensure_ascii=False))
