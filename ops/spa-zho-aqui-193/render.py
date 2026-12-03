import json,re,sys,collections
R=json.load(open(sys.argv[1])); out=sys.argv[2]
def esc(t): return (t or '').replace('|','\\|')
def fin(r):
    if r['new_es']=='DELETE': return 'DELETE'
    if r.get('dupcls')=='DUP': return 'DELETE (dup)'
    return r['new_es']
ph=[r for r in R if r['kind']=='phrase']
scanlike=[r for r in ph if 150<=r['seed']<=300 and re.search(r'aquí[?.!]?$',r['es']) and '这' not in r['zh']]
fp=[r for r in scanlike if r['cls'] in ('KEEP','AMBIGUOUS')]
sp=[r for r in R if fin(r) not in ('DELETE','DELETE (dup)') and r['new_es']!=r['es']]
spchars=2*sum(len(r['new_es']) for r in sp)
dels=[r for r in R if fin(r).startswith('DELETE')]
dups=[r for r in R if r.get('dupcls')=='DUP']; twins=[r for r in R if r.get('dupcls')=='TWIN']
zc=[r for r in R if r['new_zh']!=r['zh']]; zchars=sum(len(r['new_zh']) for r in zc)
alt=[r for r in R if r.get('alt_es')]; altchars=2*sum(len(r['alt_es']) for r in alt)
c=collections.Counter(r['cls'] for r in R)
kd=collections.Counter(r['kind'] for r in R)
seeds=collections.Counter(r['seed']//50*50 for r in R)
S=[]
w=S.append
w('# spa_for_zho: the aquí fix plan (cs #193, 3 Dec 2026)\n')
w('**PLAN ONLY. Nothing has been written to the course and no audio was made.** Read from the nightly QA copy `ssi_copy_20261202t033000z`.\n')
w('> **For the later apply: write the rows FIRST, then render the audio** (record-after-rows). The female/male speaker preparation reads the row text, so it must see the new text.\n')
w('## The totals\n')
w(f'- **Rows with "aquí" in the Spanish: {len(R)}.** That is {kd["phrase"]} practice rows, {kd["lego"]} LEGO and {kd["seed"]} seed sentences, across all 668 seeds. By seed band: ' + ', '.join(f'{k}–{k+49}: {v}' for k,v in sorted(seeds.items())) + '. The scan saw only seeds 150–300.')
w(f'- **DROP aquí** (the Chinese has no "here" or "there"): **{c["DROP"]}**.')
w(f'- **THERE** (the Chinese says 那里/那边): **{c["THERE"]}**. allí is not taught until S0289L02 (ahí at S0258L01), so it cannot be used in seeds 196–289 (P1/K14). In 24 rows the plan changes the **Chinese** 那里 to 这里 and keeps the Spanish. In S0258 the trailing aquí is dropped because "de ahí" already says 那边. S0289L01 #4 gets the same Chinese fix. **Kai\'s choice:** if you want allí anyway, that costs {altchars:,} Spanish characters across {len(alt)} rows and breaks P1 in each of them.')
w(f'- **KEEP** (the Chinese has 这里/这儿/这附近): **{c["KEEP"]}**. That includes all 5 seed sentences and the LEGO S0034L05 "她们在这里 | están aquí". 2 of them still change: S0276L01 #4 has aquí twice, so one is dropped. S0135 "ir aquí" is flagged but left alone.')
w(f'- **AMBIGUOUS: {c["AMBIGUOUS"]}**, all about 来/来了 ("come", which implies "here"). The default keeps the Spanish and makes the Chinese say 在这里, because venir is untaught at seed 156 and vino is untaught until seed 414. Two DROP rows (不见了 "missing") are also flagged as ambiguous.')
w(f'- **Rewordings: {sum(r["rw"] for r in R)}**, each marked "reworded" in its reason.')
w(f'- **False positives** against the scan\'s own detector (seeds 150–300, ending in aquí, no 这 in the Chinese): {len(scanlike)} rows match it. **{len(fp)} of them are not stray aquí:** all of them 来/来了 rows (the Chinese implies "here"). That matches the scan\'s 307. The scan\'s detector also counts the 那里 rows as "no 这里", and those are real faults of a different kind (see THERE). Outside seeds 150–300 there are a further 72 aquí rows, all read here.')
w(f'- **Duplicates: {len(dups)} rows become exact duplicates** (same Chinese AND same Spanish as a sibling in the same basket), so the plan **deletes** them. Another **{len(twins)} rows become Spanish twins whose Chinese differs**: keep them, flagged (Kai\'s 1 Dec rule). Plus 1 outright delete (S0246L01 #6, where the Spanish is not what the Chinese says). **Total deletes: {len(dels)}.** Finding: many baskets already hold the same row without aquí. That suggests aquí was tacked on to make rows look different from each other.')
w('- **The two wrong LEGOs:** S0051L03 西班牙语|amigo should be **朋友|amigo**. S0122L02 主意|buena should be **好|buena**. Their intro texts are wrong too: they say 「事」 and 「经过」. Details below.')
w(f'- **Characters, Spanish target audio:** Σ len(new Spanish) × 2 voices over every changed row that is not deleted ({len(sp)} rows) = **{spchars:,} characters**. Deletes cost 0.')
w(f'- **Characters, Chinese known side:** {len(zc)} rows get new Chinese (24 THERE + S0289 + 4 ambiguous) = **{zchars} characters**. Add the two LEGOs: their LEGO clips (朋友 2, 好 1) and their intros (about 12 + 19), so **about 34 characters**. Chinese-side total about **{zchars+34}**.')
w('- **Female-voice variant rows:** none. spa_for_zho has no separate female-variant rows; target2 is the second voice on the same row and is counted in the ×2.')
w('- **Seen, not fixed (outside this plan):** extra "antes", "desde antes", "hoy" or "anoche" words that the Chinese does not say (rows marked ⚑), "pensé" where the Chinese says 你以为, and stray "¿" in the Chinese of S0281L01 #4. These belong to the scan\'s other rows (#3–#5).\n')
w('Columns: **seed** = seed · LEGO index · row position (B = build, U = use). **proposed** shows the new Spanish. A new Chinese appears as "ZH→".\n')
def row(r):
    sid=f"{r['seed']}" + (f" L{r['lego']:02d} #{r['pos']} {'B' if r['role']=='build' else 'U' if r['role']=='use' else r['role'][:1].upper()}" if r['kind']=='phrase' else (f" L{r['lego']:02d} LEGO" if r['kind']=='lego' else ' SEED'))
    p=fin(r)
    if p==r['es']: p='(same)'
    if r['new_zh']!=r['zh']: p=(p+' · ' if p!='(same)' else '(Spanish same) · ')+'ZH→'+r['new_zh']
    note=r['note']
    if r['rw']: note='reworded. '+note
    if r.get('dupcls')=='DUP': note+=' **'+r['dup']+' — propose delete.**'
    elif r.get('dupcls')=='TWIN': note+=' '+r['dup']+' — Chinese differs: keep, flag.'
    if r['amb'] and r['cls']!='AMBIGUOUS': note='AMBIGUOUS. '+note
    if r['other']: note+=' ⚑ '+', '.join(r['other'])
    return f"| {sid} | {esc(r['lego_txt'])} | {esc(r['zh'])} | {esc(r['es'])} | {esc(p)} | {esc(note)} |"
for title,cls in (('DROP aquí','DROP'),('THERE (那里/那边)','THERE'),('AMBIGUOUS (来/来了)','AMBIGUOUS'),('KEEP','KEEP')):
    rs=[r for r in R if r['cls']==cls]
    w(f'\n## {title}: {len(rs)} rows\n')
    w('| seed | LEGO | Chinese | Spanish now | proposed | reason |'); w('|---|---|---|---|---|---|')
    for r in sorted(rs,key=lambda r:(r['seed'],r['lego'] or 0,r['pos'] or 0)): w(row(r))
w('''
## The two LEGOs

**S0051L03 · 西班牙语 | amigo → 朋友 | amigo.** Seed 51 is 我喜欢和朋友做有趣的事 | Disfruto haciendo cosas interesantes con mis amigos. All 8 of its rows already say 朋友 in the Chinese (和朋友说西班牙语 | hablar español con un amigo, and so on), so **no practice row's Chinese changes.** The LEGO clash with S0265L01 "朋友那个|amigo" goes away, since both will say 朋友 → amigo. S0051L04 和朋友们|con mis amigos stays distinct (the plural, with mis). Re-record: the LEGO's Chinese clip (朋友, 2 characters). The intro also needs re-recording: it currently says 西班牙语里。「事」。如「我喜欢和朋友做有趣的事。」。是： ("thing"), and should be **西班牙语里。「朋友」。是：** (about 12 characters). 0 Spanish characters.

**S0122L02 · 主意 | buena → 好 | buena.** Seed 122 is 我觉得那是个好主意 | Creo que es una buena idea. S0122L01 is already 主意|idea, so today 主意 points at two Spanish words (a ZUT fault). 好 fits all 7 of its rows: 好主意 | buena idea, 那是个好主意, 很好的主意 | una idea muy buena, 你的主意很好 | tu idea es buena, and so on. **No practice row's Chinese changes.** Watch: 好 is already the component 好|bien in S0013L02 很好|muy bien, S0128 and S0140, so a bare 好 prompt can mean bien or buena. **Proposed intro:** **西班牙语里。「好」。如「好主意」。是：** (about 19 characters). It disambiguates by example (K23). The current intro says 「经过」 ("passed by"), which is wrong. **Alternative:** 好主意 | buena idea would avoid the 好 clash, but 2 rows (很好的主意 | una idea muy buena, 你的主意很好 | tu idea es buena) would no longer contain the LEGO and would need rewording. Recommendation: 好 | buena with the example intro. Re-record: the LEGO's Chinese clip (1 character) and the intro. 0 Spanish characters.

## How this was made
One read of the QA copy with the committed `tools/course-optimization/course-dump-readonly-2026-10-14.cjs`, run unchanged. Every row containing "aquí" was pulled from the dump file. Each one was sorted by whether its Chinese has 这里/这儿/这边/这附近 or 那里/那儿/那边, and then **all 379 were read**. Hand calls are listed as overrides in the plan script. "Taught" means the first seed where the exact Spanish word appears in a seed sentence, a LEGO or a component. Duplicates were checked within the same basket after the rewrites, with punctuation and case folded.
''')
open(out,'w').write('\n'.join(S))
print(len(R),c,len(scanlike),len(fp),len(dups),len(twins),len(dels),len(sp),spchars,len(zc),zchars,altchars)
