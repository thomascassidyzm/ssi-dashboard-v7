exec(open('lib.py').read()); import json,sys
O=json.load(open('ops.json')); T=[sum(o['c'][j] for o in O) for j in(0,1,2)]
import collections
def esc(x): return x.replace('|','/')
A={'xxx':'full','---':'none','reuse':'reuses existing clips','-xx':'Hindi only','x--':'English only'}
DEV={'S0077L03':'plan said "how = कितनी"; "how quickly" is the whole seed chunk','S0188L02':'plan said "need", which clashes with need = चाहिए in seed 96','S0058L01B03':'frees "enough time" for seed 294','S0259L02U02':'frees "a great idea" for seed 272','S0209L02B01':'frees "meeting" for seed 277','S0266L01B02':'frees "my father" for seed 240'}
FI=[('F3','Family 3: thesaurus English',"**Approved** (Kai, 15 Dec 14:03Z), reworded or re-cut where the word alone cannot be said naturally. Rows in seeds 301 to 668 follow the new English so that one Hindi word keeps one English word."),
('F3n','Family 3n: Hindi seed and English seed disagree',"**Approved, changed by Kai**: fix the Hindi by default, the English where that avoids clashes, hold anything unclear. In these 13 the seed's LEGO and its practice phrases already use the new English, so changing the English is the clean side."),
('F2n','Family 2n: split LEGOs',"**Changed by Kai**: the LEGOs are not grown; easy build-up phrases are added instead."),
('F4','Family 4: duplicate rows',"**Approved.** 18 deletions. Two of them (S0191L01U05, S0229L01U06) are twins found in the live data after the plan was written."),
('F5','Family 5: question marks',"**Approved.** Also includes the re-cut of seed 8, whose LEGO stopped before its verb."),
('F6','Family 6: words used before they are taught',"**Decided by Kai's own rule**: the word becomes a LEGO at the earliest seed that has it; a phrase is reworded only when no earlier seed does."),
('F7','Family 7: first meeting with मैं',"**Settled by the course method**: one row, using the clips the LEGO already has."),
('F8','Family 8: seed sentence as a practice phrase',"**Approved with a near-duplicate watch.** These 12 have no near twin in their basket, and every LEGO is already taught."),
('F9','Family 9: पहले दिन with and without ही',"**Approved: merge if the Hindi is natural merged.** It is: ही only adds emphasis (\"on the very first day\"), so पहले दिन alone is right for \"on the first day\" [1][2][3].")]
n=collections.Counter(o['k'].split(',')[0] for o in O)
out=[]; w=out.append
w('# Hindi for English speakers: final list of the approved fixes\n')
w(f'''Nothing has been changed yet. This is the exact list, checked against the live course on 26 December (668 seeds, 1,402 LEGOs, 13,520 rows; the live text and audio links matched the copy the list was built from).

**{len(O)} changes. Re-recording costs at most {sum(T):,} characters, all on Cartesia; Azure 0, ElevenLabs 0.** English {T[0]:,}, Hindi in both voices {T[1]:,}, introductions {T[2]:,}. Recording each repeated line only once brings it to about 11,000, and lines the course already has could bring it to about 10,000.

{sum(1 for o in O if o["a"]=="---")} of the changes sit where there is no audio, so they cost nothing. {sum(1 for o in O if o["a"]=="reuse")} more reuse clips that already exist.

| Family | Kai's answer | Changes | English | Hindi | Introductions |
|---|---|---|---|---|---|''')
S1={'F3':'approved','F3n':'approved, changed','F2n':'changed','F4':'approved','F5':'approved','F6':"Kai's standing rule",'F7':'course method','F8':'approved, with watch','F9':'approved'}
for f,t,_ in FI:
  x=[o for o in O if o['f']==f]; w(f"| {t.replace('Family ','')} | {S1[f]} | {len(x)} | "+' | '.join(f"{sum(o['c'][j] for o in x):,}" for j in(0,1,2))+' |')
w('\nFamilies 1 and 2 (with 2k) were approved and already applied on 15 December, apart from the held items at the end.\n')
w('In the tables, "audio now" is what the row has today: full means English and both Hindi voices. ▲ marks a line that differs from the wording in the approved plan, with the reason. A row number such as S0038L01U02 is seed 38, LEGO 1, practice phrase 2; B is a build-up phrase, C a word part of the LEGO.\n')
def tbl(rows,h):
  w('| '+' | '.join(h)+' |\n|'+'---|'*len(h)); [w('| '+' | '.join(esc(str(c)) for c in r)+' |') for r in rows]; w('')
def both(a,b): return f'{a} = {b}'
for f,t,s in FI:
  x=[o for o in O if o['f']==f]; w(f'## {t}\n\n{s}\n')
  ch=[o for o in x if o['nk'] and o['ok'] and not o.get('late')]; nw=[o for o in x if o['nk'] and not o['ok'] and 'component' not in o['k']]
  co=[o for o in x if 'component' in o['k']]; de=[o for o in x if not o['nk']]; la=[o for o in x if o.get('late')]
  if ch: w('**Changed**\n'); tbl([(o['id']+(' ▲' if o['id'] in DEV else ''),{'L':'LEGO','s':'seed','r':'phrase'}[o['k'][0]] ,both(o['ok'],o['ot']),both(o['nk'],o['nt'])+(f" (▲ {DEV[o['id']]})" if o['id'] in DEV else ''),A.get(o['a'],o['a']),sum(o['c'])) for o in ch],['Item','Kind','Now','Becomes','Audio now','Characters'])
  if nw: w('**Added**\n'); tbl([(o['id'].rstrip('+'),both(o['nk'],o['nt']),'reuses the seed or LEGO clips' if o['a']=='reuse' else 'seed range has no audio' if o['a']=='---' else 'new',sum(o['c'])) for o in nw],['Item','New line','Audio','Characters'])
  if co:
    g=collections.OrderedDict()
    for o in co: g.setdefault(o['id'][:8],[]).append(o)
    w('**Word parts added, so the longer LEGOs can be taken apart**\n'); tbl([(i,'; '.join(both(o['nk'],o['nt']) for o in v),sum(sum(o['c']) for o in v)) for i,v in g.items()],['LEGO','Parts','Characters'])
  if de: w('**Deleted**\n'); tbl([(o['id'],'LEGO' if o['k'][0]=='L' else 'phrase',both(o['ok'],o['ot']),o['why'],A.get(o['a'],o['a'])) for o in de],['Item','Kind','Line','Why','Audio now'])
  if la:
    w(f'**English of {len(la)} later rows (Hindi unchanged, no audio, 0 characters)**\n'); tbl([(o['id'],o['ok'],o['nk']) for o in la],['Item','Now','Becomes'])
w('''## Held: Kai to decide, not applied

| Item | Why it is held | Suggestion |
|---|---|---|
| Seed 70, LEGO "to tell" = बताना | Clashes with seed 222, "to tell" = बताने. The LEGO label stays; its odd phrases are still fixed above. | Grow seed 222 to "trying to tell" = बताने की कोशिश |
| Seed 227, LEGO "brand new" = नया | Turning it off, as planned, would leave seed 227 with no basket that plays. | Make it "something new" = कुछ नया and keep it on |
| Seed 266, LEGO "father" = पिता | Four phrases say "my father" = मेरे पिता; seed 240 now teaches मेरे पिताजी. | Change seed 266 to पिताजी |
| "dad" = पिताजी, 13 phrases after seed 300 | The LEGO no longer says "dad". Natural English, so left alone. | Leave |
| "useless" = बेकार, 14 phrases after seed 300 | The LEGO now says "rubbish", which does not fit "useless to lose hope". | Leave |
| Seed 315, "necessity of buying" (3 phrases) | Must keep "of buying", the LEGO taught there. | Leave |
| Seed 351 | English says "alone" in one LEGO and "on my own" in the next for the same Hindi. | Needs one choice |
| Seed 464 | Hindi says "my own room number" (अपना कमरा नंबर). | Fix the Hindi seed |
| Seed 493 | "ahead" and "next" both compete with अगले. | Needs one choice |
| Seed 527, LEGOs 2 and 4 | "who did" and "narrated" are odd alone, and changing them clashes. | Grow each to a chunk |
| Seed 568 | English and Hindi differ and neither side is clearly right. | Needs one choice |
| Seed 587, LEGO 3 | "we had eggs" = हम अंडे खाएँ, but the Hindi means "we eat eggs". | Correct the Hindi first, then add build-ups |
| Seed 181, phrase "my mother is here" = अपनी माँ यहाँ है | Its twin is deleted above; the one kept is wrong Hindi. | मेरी माँ यहाँ हैं |
| Seed 251 (LEGO open), and 163, 189, 254, 273, 284 (no new LEGO) | The seed sentence has no basket to sit in. | Leave until those seeds have a new LEGO |

Still open from 15 December: seed 245 LEGOs 2 and 3; seed 121 "my own" = अपनी; seed 139 "sorry" = माफ़; seed 224 "started"; seed 233 "knows" = जानती; seed 244 "learnt"; seed 159 LEGO 2 "uttering" = कह; seed 251 LEGOs 1 and 2; and "you think" = सोचते हैं taught twice (seeds 135 and 162).

No change was needed in seeds 315, 328, 334, 343 to 345, 434, 485, 490, 567 and 597. In 343 to 345 जिसने is right: it continues the sentence begun in seed 342 [4][5].
''')
f5=open('f5left.txt').read().split()
PI={p['id'].split(':')[-1]:p for p in D['phrases']}
w(f'### Question marks missed by the plan ({len(f5)} phrases, seeds 1 to 300)\n\nOnly one side has a question mark. Not in the approved list, so not applied.\n')
tbl([(i,both(PI[i]['known_text'],PI[i]['target_text'])) for i in f5],['Item','Line'])
nd=[42,47,64,70,79,88,92,106,119,123,124,131,134,146,150,151,152,158,160,161,171,172,174,175,182,191,197,199,201,205,208,210,230,239,240,241,242,244,245,247,248,249,255,267,274,286,290,296]
txt=open('d.out').read(); rows=[]
for b in re.split(r'\n(?=S\d+ \[)',txt):
  m=re.match(r'S(\d+) \[.*?\] (.*)',b)
  if m and int(m[1]) in nd:
    c=[re.match(r'\s+~ ([\d.]+)/([\d.]+) (\S+) \[.*?\] (.*)',l) for l in b.split('\n')[1:]]; c=[q for q in c if q]
    q=max(c,key=lambda q:float(q[1])+float(q[2])); rows.append((m[1],m[2].split(' = ')[1],q[3],q[4].split(' = ')[1] if q[1]=='1.00' else q[4]))
w(f'### Near-duplicates of the seed sentence ({len(rows)}, seeds 1 to 300)\n\nThe basket already has a phrase that is almost the seed sentence but not quite. Adding the seed sentence too would teach two versions of the same line. **Suggestion: change the existing phrase to the exact seed sentence and use the seed\'s clips, 0 characters.** Not applied. The Hindi differs even where the English is identical, so these deserve a look: seeds 42, 151, 158, 171, 199, 201, 239, 241, 245, 255 and 290.\n')
tbl(rows,['Seed','Seed sentence','Phrase','What the phrase says now'])
w('''Seeds 7, 117 and 275 have the seed's exact Hindi with slightly different English; left alone. The 362 seeds from 301 to 668 that lack the row are for the course builder, as Kai said.

## Notes for the apply

- The 13 English seed changes in family 3n make those seeds differ from the shared English spine. Kai allowed the English side where the Hindi side clashes; this is the consequence.
- Seed 107's own Hindi has an awkward word order. The new row repeats the seed as it stands.
- "Young" for a dog = छोटा is the one meaning without a published source: Wiktionary gives "small" and "younger" [6]. It comes from the seed itself.
- The stored voice settings still name the old Azure voices; the course's clips are on Cartesia. The apply uses the Cartesia voices and does not touch the settings.

## Sources

1. https://elon.io/grammar/hindi/word-order/contrastive-focus-with-hii
2. https://en.wiktionary.org/wiki/ही
3. https://blogs.transparent.com/hindi/the-hindi-particle-hi-explained/
4. https://en.wikipedia.org/wiki/Hindi_pronouns
5. https://en.wiktionary.org/wiki/जो
6. https://en.wiktionary.org/wiki/छोटा
7. सहमत takes से: https://elon.io/learn-hardcore-hindi/lexicon/1082748/
8. मुलाक़ात करना: https://rekhtadictionary.com/meaning-of-mulaaqaat-karnaa?lang=hi and https://taj.oasis.unc.edu/Hindi.Less.10/grammar06.html
9. Word meanings, each at https://en.wiktionary.org/wiki/ followed by the word: पाना, हैरानी, ज़रा, अंदाज़ा, बुज़ुर्ग, संभावित, आश्चर्य, पर्याप्त, काफ़ी, बेकार, शानदार, पक्का, बताना, मुफ़्त
''')
print([n for n in nd if str(n) not in [x[0] for x in rows]]);open('list.md','w').write('\n'.join(out)); print(len(rows),len(f5),len(O),sum(T),n)
