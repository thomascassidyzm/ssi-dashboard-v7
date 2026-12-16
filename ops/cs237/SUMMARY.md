# North v2 drafts — duplicates, 'dal', re-paged (cs #237)

Data: the Popty seeds export of cym_nv2_for_eng, taken 16 Dec 09:56. No course changes were made.

## Duplicates in the #206 drafts (before → after)
| Belt | drafts | exact | near | internal | dal |
|---|---|---|---|---|---|
| White | 40 | 13 | 0 | 6 | 1 |
| Yellow | 44 | 14 | 0 | 6 | 5 |
| Orange | 66 | 8 | 0 | 1 | 4 |
| Green | 63 | 6 | 0 | 0 | 0 |
| Blue | 167 | 11 | 1 | 0 | 0 |
| Purple | 401 | 59 | 2 | 0 | 0 |
| Brown | 441 | 90 | 2 | 1 | 3 |
| Black | 29 | 3 | 0 | 0 | 0 |

- What the duplicates matched: LEGOs (88), component+LEGO (32), seeds (33), a later basket's build (34) or use (9). Example: the S0001L01 draft "dw i isio siarad" is the existing S0001L02B01.
- Outcome: 35 duplicates were turned into moves from the basket that already holds them; 188 drafts were dropped and redrafted.
- After the fix, every belt shows **0 exact, 0 near, 0 internal and 0 dal** (`dups-after.json`).
- **Why it happened:** #206's gate only compared a draft with its own LEGO's basket and drafts. It never looked at seed sentences, other LEGOs, components, other baskets or other LEGOs' drafts.
- **The fix:** `ops/cs206/draft-nv2.cjs` now checks each draft against the whole course and against every other draft, ignoring mutations and contractions. It bans dal/ddal and counts moves towards the minimum.

## 'dal'
The live course still has 202 rows containing 'dal' (7 seeds, 9 LEGOs, 88 build, 88 use, 10 components). The seeds:
- S0007 dw i dal angen ymarfer siarad Cymraeg
- S0008 dw i dal isio gwella
- S0021 ond mae dal rhaid i mi wella
- S1410 maen nhw’n dal i gwffio efo’i gilydd
- S1440 …tra maen nhw dal yn ifanc
- S1563 fyswn i ddim wedi medru dal ati’n hirach
- S1593 …oedd dal rhaid i mi rannu

The 13 drafts that used 'dal' were all removed (White 1, Yellow 5, Orange 4, Brown 3). I found no earlier job that removed 'dal': I searched git log (all branches) in Popty and the learning app, plus cs memory. The full row list is `dalRows` in `ops/cs237/dups.json`.

## Pages (unmarked = accepted)
1. White (replacements, 6), Yellow, Orange, Green, Blue — 390 items: https://watson.saysomethingin.app/k/gpvlepfMGdZYqSktlokSgJ/d/3b314d45
2. Purple 1/2 — 252: https://watson.saysomethingin.app/k/N1N5p2prsQTxQOQD2_I1yx/d/186703f2
3. Purple 2/2 — 252: https://watson.saysomethingin.app/k/A9gn8E32PGUvooHZ-Q_Hzi/d/b4eaec06
4. Brown 1/2 — 276: https://watson.saysomethingin.app/k/SkueUpCKw1V4J71ISpLovp/d/742d63dd
5. Brown 2/2 and Black — 305: https://watson.saysomethingin.app/k/5sSYlXXuFoKGMCPTNYcFvN/d/7e9389da

## Gaps
- **Still below 3 build + 5 use:**
  - White: 28 slots. These are the dal LEGOs S0007L02, S0008L01 and S0021L01, which need Aran's ruling on the seed, plus seeds 1–2, whose vocabulary is too small.
  - Yellow: 3 slots. Orange: 4 slots.
  - Brown: 8 slots in 7 LEGOs, including S0291L02 'dal' = hold.
- **Not checked:** I did not read the content_edits ledger, because that needs the DB. estate-search refused this worker.
- **Page count:** five pages, not the arithmetic minimum of three. Purple and Brown are each over 500 items and so must be split; I kept every other split on a belt boundary.
- **Aran's note:** "fy X / fy X i" variation is used only where it comes up naturally.


# South (cym_sv2_for_eng) — duplicate check, REPORT ONLY

The South seeds export was taken 16 Dec at 09:56, after the #209 applies, so the added rows are in it; each row is compared with every row except itself. The pending drafts come from branch cs/205-south-drafts-finish-purple-brown, which contains the cs/197 drafts plus the Purple/Brown/Black finish. The match rule is the same as for North: an exact match ignores case, punctuation and apostrophes; a near match differs only by a mutation or contraction. Moves (rows carrying metadata.moved_from) are counted but not flagged, because they reuse an existing row by design.

## Applied South rows (#209)
| Belt | event | inserted | of which moves | new rows | exact dup | near dup | dal |
|---|---|---|---|---|---|---|---|
| white | 8579c642 | 48 | 12 | 36 | 15 | 0 | 1 |
| yellow | 43d7ebaf | 53 | 7 | 46 | 17 | 0 | 5 |
| orange | a69bc47d | 78 | 17 | 61 | 14 | 0 | 5 |

## Pending South drafts (Green to Black, not applied)
| Belt | drafts | exact | near | internal | dal |
|---|---|---|---|---|---|
| Green | 65 | 10 | 3 | 0 | 0 |
| Blue | 194 | 26 | 0 | 0 | 2 |
| Purple | 292 | 38 | 1 | 0 | 0 |
| Brown | 822 | 56 | 0 | 7 | 0 |
| Black | 40 | 3 | 0 | 1 | 0 |

The matched rows are: LEGOs 103, seed sentences 59, builds in other baskets 65, uses 13, components 41. That is the same pattern as North: a phrase that only restates a LEGO or the seed sentence.

## Applied duplicate rows (live, added by #209)
The id is the added row; the → part is what it duplicates.

- [8579c642] `S0001L01B01` dw i’n moyn siarad / I want to speak → build S0001L02B01 "dw i’n moyn siarad"
- [8579c642] `S0001L01U01` dw i’n moyn siarad Cymraeg / I want to speak Welsh → seed S0001 "dw i’n moyn siarad Cymraeg"
- [8579c642] `S0001L02B02` siarad Cymraeg / to speak Welsh → build S0001L03B01 "siarad Cymraeg"
- [8579c642] `S0001L02U01` dw i’n moyn siarad Cymraeg / I want to speak Welsh → seed S0001 "dw i’n moyn siarad Cymraeg"
- [8579c642] `S0001L03U01` dw i’n moyn siarad Cymraeg / I want to speak Welsh → seed S0001 "dw i’n moyn siarad Cymraeg"
- [8579c642] `S0002L01U01` dw i’n trio dysgu Cymraeg / I’m trying to learn Welsh → seed S0002 "dw i’n trio dysgu Cymraeg"
- [8579c642] `S0002L01U03` dw i’n trio dysgu / I’m trying to learn → build S0002L02B01 "dw i’n trio dysgu"; seed S1002 "dw i’n trio dysgu"
- [8579c642] `S0002L01U05` dw i’n moyn trio dysgu Cymraeg / I want to try to learn Welsh → build S0003L01B05 "dw i’n moyn trio dysgu Cymraeg"
- [8579c642] `S0002L02U04` dw i’n trio dysgu Cymraeg / I’m trying to learn Welsh → seed S0002 "dw i’n trio dysgu Cymraeg"
- [8579c642] `S0003L01U03` dw i’n mynd i ddysgu Cymraeg / I’m going to learn Welsh → seed S0003 "dw i’n mynd i ddysgu Cymraeg"
- [8579c642] `S0004L01U02` dw i’n mynd i drio ymarfer / I’m going to try to practise → seed S0004 "dw i’n mynd i drio ymarfer"
- [8579c642] `S0005L01U02` dw i’n moyn trio ymarfer siarad Cymraeg / I want to try to practise speaking Welsh → use S0004L01U01 "dw i’n moyn trio ymarfer siarad Cymraeg"; seed S0005 "dw i’n moyn trio ymarfer siarad Cymraeg"
- [8579c642] `S0006L01U01` alla i ddim cofio sut i siarad Cymraeg / I can’t remember how to speak Welsh → seed S0006 "alla i ddim cofio sut i siarad Cymraeg"
- [8579c642] `S0006L02U01` alla i ddim cofio sut i siarad Cymraeg / I can’t remember how to speak Welsh → seed S0006 "alla i ddim cofio sut i siarad Cymraeg"
- [8579c642] `S0006L02U02` dw i’n trio cofio sut i siarad Cymraeg / I’m trying to remember how to speak Welsh → build S0006L03B02 "dw i’n trio cofio sut i siarad Cymraeg"
- [8579c642] `S0007L02U05` dw i dal angen dysgu sut i siarad Cymraeg / I still need to learn how to speak Welsh → — · **dal**
- [43d7ebaf] `S0008L01U03` dw i dal yn moyn gwella / I still want to improve → seed S0008 "dw i dal yn moyn gwella" · **dal**
- [43d7ebaf] `S0008L01U04` dw i dal yn moyn dysgu sut i siarad Cymraeg / I still want to learn how to speak Welsh → — · **dal**
- [43d7ebaf] `S0008L01U05` dw i dal yn moyn trio siarad Cymraeg / I still want to try to speak Welsh → — · **dal**
- [43d7ebaf] `S0009L01U01` dw i’n trio dweud rhywbeth yn Gymraeg / I’m trying to say something in Welsh → seed S0009 "dw i’n trio dweud rhywbeth yn Gymraeg"
- [43d7ebaf] `S0009L01U03` dw i’n mynd i drio dweud rhywbeth yn Gymraeg / I’m going to try to say something in Welsh → use S0024L01U06 "dw i’n mynd i drio dweud rhywbeth yn Gymraeg"
- [43d7ebaf] `S0009L01U05` dw i dal angen dweud rhywbeth / I still need to say something → — · **dal**
- [43d7ebaf] `S0009L02U01` dw i’n trio dweud rhywbeth yn Gymraeg / I’m trying to say something in Welsh → seed S0009 "dw i’n trio dweud rhywbeth yn Gymraeg"
- [43d7ebaf] `S0009L03U01` dw i’n trio dweud rhywbeth yn Gymraeg / I’m trying to say something in Welsh → seed S0009 "dw i’n trio dweud rhywbeth yn Gymraeg"
- [43d7ebaf] `S0009L03U03` dw i dal yn moyn dweud rhywbeth yn Gymraeg / I still want to say something in Welsh → use S0010L01U04 "dw i dal yn moyn dweud rhywbeth yn Gymraeg" · **dal**
- [43d7ebaf] `S0009L03U04` dw i’n mynd i drio dweud rhywbeth yn Gymraeg / I’m going to try to say something in Welsh → use S0024L01U06 "dw i’n mynd i drio dweud rhywbeth yn Gymraeg"
- [43d7ebaf] `S0010L01U05` alla i ddim cofio beth dw i’n moyn dweud / I can’t remember what I want to say → seed S0010 "alla i ddim cofio beth dw i’n moyn dweud"
- [43d7ebaf] `S0012L02U02` ac o’n i’n moyn dweud rhywbeth / and I wanted to say something → seed S0012 "ac o’n i’n moyn dweud rhywbeth"
- [43d7ebaf] `S0016L01U05` dw i wedi anghofio sut i ddweud beth dw i’n moyn dweud / I’ve forgotten how to say what I want to say → seed S0016 "dw i wedi anghofio sut i ddweud beth dw i’n moyn dweud"
- [43d7ebaf] `S0017L01U02` dw i wedi bod yn dysgu Cymraeg am fis / I’ve been learning Welsh for a month → seed S0017 "dw i wedi bod yn dysgu Cymraeg am fis"
- [43d7ebaf] `S0017L02U01` dw i wedi bod yn dysgu Cymraeg am fis / I’ve been learning Welsh for a month → seed S0017 "dw i wedi bod yn dysgu Cymraeg am fis"
- [43d7ebaf] `S0018L01U01` dw i wedi bod yn siarad Cymraeg am biti mis nawr / I’ve been speaking Welsh for about a month now → seed S0018 "dw i wedi bod yn siarad Cymraeg am biti mis nawr"
- [43d7ebaf] `S0018L01U02` dw i wedi bod yn siarad Cymraeg am biti mis / I’ve been speaking Welsh for about a month → use S0018L02U03 "dw i wedi bod yn siarad Cymraeg am biti mis"
- [43d7ebaf] `S0018L01U03` dw i wedi bod yn siarad am biti mis / I’ve been speaking for about a month → build S0027L01B07 "dw i wedi bod yn siarad am biti mis"
- [43d7ebaf] `S0019L01U02` o’n i’n trio dweud rhywbeth yn Gymraeg / I was trying to say something in Welsh → use S0012L01U11 "o’n i’n trio dweud rhywbeth yn Gymraeg"; seed S0019 "o’n i’n trio dweud rhywbeth yn Gymraeg"
- [43d7ebaf] `S0019L01U03` o’n i’n trio cofio sut i ddweud rhywbeth / I was trying to remember how to say something → use S0023L01U11 "o’n i’n trio cofio sut i ddweud rhywbeth"
- [a69bc47d] `S0021L01U02` mae rhaid i fi ymarfer siarad mwy / I must practise speaking more → build S0021L02B05 "mae rhaid i fi ymarfer siarad mwy"
- [a69bc47d] `S0021L01U04` mae rhaid i fi ddysgu mwy / I must learn more → build S0021L02B03 "mae rhaid i fi ddysgu mwy"
- [a69bc47d] `S0021L03U02` mae dal rhaid i fi ymarfer siarad mwy / I still must practise speaking more → seed S0021 "mae dal rhaid i fi ymarfer siarad mwy" · **dal**
- [a69bc47d] `S0021L03U03` mae dal rhaid i fi ddysgu sut i siarad Cymraeg / I still must learn how to speak Welsh → — · **dal**
- [a69bc47d] `S0021L03U04` ond mae dal rhaid i fi ymarfer / but I still must practise → — · **dal**
- [a69bc47d] `S0021L03U05` mae dal rhaid i fi gofio beth dw i’n moyn dweud / I still must remember what I want to say → — · **dal**
- [a69bc47d] `S0022L01U04` mae dal gyda fi fwy i ymarfer / I’ve still got more to practise → seed S0022 "mae dal gyda fi fwy i ymarfer" · **dal**
- [a69bc47d] `S0024L02U01` dw i’n meddwl hoffen i siarad Cymraeg gyda ti / I think I’d like to speak Welsh with you → seed S0024 "dw i’n meddwl hoffen i siarad Cymraeg gyda ti"
- [a69bc47d] `S0024L02U02` hoffen i ymarfer siarad Cymraeg gyda ti / I’d like to practise speaking Welsh with you → build S0024L03B07 "hoffen i ymarfer siarad Cymraeg gyda ti"
- [a69bc47d] `S0025L02U01` dw i ddim yn siŵr os galla i siarad Cymraeg / I’m not sure if I can speak Welsh → seed S0025 "dw i ddim yn siŵr os galla i siarad Cymraeg"
- [a69bc47d] `S0025L03U02` dw i ddim yn siŵr os galla i siarad Cymraeg / I’m not sure if I can speak Welsh → seed S0025 "dw i ddim yn siŵr os galla i siarad Cymraeg"
- [a69bc47d] `S0032L01U05` ti angen gwneud rhywbeth eto / you need to do something again → seed S0032 "ti angen gwneud rhywbeth eto"
- [a69bc47d] `S0035L01U05` ddwedest ti rywbeth diddorol / you said something interesting → seed S0035 "ddwedest ti rywbeth diddorol"
- [a69bc47d] `S0036L01U03` alla i ddim cofio be’ ddwedest ti / I can’t remember what you said → seed S0036 "alla i ddim cofio be’ ddwedest ti"
- [a69bc47d] `S0038L01U03` pa mor hir wyt ti ’di bod yn dysgu? / how long have you been learning? → seed S0038 "pa mor hir wyt ti ’di bod yn dysgu?"
- [a69bc47d] `S0039L01U01` wnest ti ddechrau wythnos yn ôl / you started a week ago → seed S0039 "wnest ti ddechrau wythnos yn ôl"; use S0039L02U01 "wnest ti ddechrau wythnos yn ôl?"; seed S0040 "wnest ti ddechrau wythnos yn ôl?"
- [a69bc47d] `S0039L01U02` wnest ti ddechrau dysgu Cymraeg / you started to learn Welsh → build S0040L01B04 "wnest ti ddechrau dysgu Cymraeg?"

## Pending duplicate drafts (fix these before Deborah marks the pages)
The ids follow the page numbering (LEGO+B/U+n).

### Green
- `S0040L01U2` wnest ti ddechrau cofio? / did you start to remember? → build S0039L01B01 "wnest ti ddechrau cofio"
- `S0040L01U3` wnest ti ddechrau trio? / did you start to try? → build S0039L01B05 "wnest ti ddechrau trio"
- `S0040L01U4` wnest ti ddechrau wythnos yn ôl? / did you start a week ago? → seed S0039 "wnest ti ddechrau wythnos yn ôl"; use S0039L02U01 "wnest ti ddechrau wythnos yn ôl?"; seed S0040 "wnest ti ddechrau wythnos yn ôl?"
- `S0040L01U5` wnest ti ddechrau gwella? / did you start to improve? → build S0039L01B02 "wnest ti ddechrau gwella"
- `S0043L01U5` gallet ti ddweud rhywbeth arall / you could say something else → near: build S0044L01B05 "allet ti ddweud rhywbeth arall?"
- `S0044L01U1` allet ti ddweud rhywbeth? / could you say something? → near: build S0043L01B06 "gallet ti ddweud rhywbeth"
- `S0044L01U3` allet ti ddweud rhywbeth yn Gymraeg? / could you say something in Welsh? → near: seed S0043 "gallet ti ddweud rhywbeth yn Gymraeg"
- `S0050L01U1` dw i ddim yn deall / I don’t understand → build S0057L01B03 "dw i ddim yn deall"
- `S0052L02U2` dw i’n moyn i ti siarad gyda fi / I want you to speak with me → seed S0052 "dw i’n moyn i ti siarad gyda fi"
- `S0056L02B1` gofyn i ti / to ask you → lego S0056L02 "gofyn i ti"; lego S0219L01 "gofyn i ti"; lego S1208L02 "gofyn i ti"; component S1208L02/c "gofyn i ti"; near: lego S1223L02 "ofyn i ti"; near: component S1223L02/c "ofyn i ti"
- `S0058L01B1` ma fe / he is → seed S0058 "ma fe"; lego S0058L01 "ma fe"
- `S0059L01B1` ma fe’n moyn / he wants → lego S0059L01 "ma fe’n moyn"; lego S1016L01 "ma fe’n moyn"; component S1016L01/c "ma fe’n moyn"; lego S1299L01 "ma fe’n moyn"; component S1299L01/c "ma fe’n moyn"
- `S0073L03B1` neithiwr / last night → lego S0073L03 "neithiwr"; lego S1042L04 "neithiwr"; lego S1234L03 "neithiwr"; lego S1278L04 "neithiwr"; lego S1453L03 "neithiwr"

### Blue
- `S0090L02B1` yn fawr iawn / very much → lego S0090L02 "yn fawr iawn"
- `S0100L01U1` dw i’n teimlo bod dal rhaid i fi ddysgu mwy / I feel that I still must learn more → — · **dal**
- `S0100L01U2` dw i’n teimlo bo’ fi ’di dysgu llawer / I feel that I’ve learnt a lot → seed S0100 "dw i’n teimlo bo’ fi ’di dysgu llawer"
- `S0107L01U1` wyliest ti’r ffilm ’na ar y teledu neithiwr? / did you watch that film on the television last night? → seed S0107 "wyliest ti’r ffilm ’na ar y teledu neithiwr?"
- `S0111L01U1` byddai’n well ’da fi ddarllen y llyfr ’na / I’d rather read that book → seed S0111 "byddai’n well ’da fi ddarllen y llyfr ’na"
- `S0112L01U1` bore ’fory / tomorrow morning → lego S1155L04 "bore ’fory"; component S1155L04/c "bore ’fory"
- `S0116L01U1` neb / nobody → lego S0116L01 "neb"
- `S0116L01U2` weles i neb / I saw nobody → lego S1370L01 "weles i neb"; component S1370L01/c "weles i neb"
- `S0117L01B1` yr un peth / the same thing → lego S0117L01 "yr un peth"; lego S1243L03 "yr un peth"; component S1243L03/c "yr un peth"
- `S0119L01U1` digon / enough → lego S0119L01 "digon"; component S1058L04/c "digon"; component S1058L04C01 "digon"
- `S0119L02U1` wyt ti’n moyn rhywbeth i yfed? / do you want something to drink? → seed S1625 "wyt ti’n moyn rhywbeth i yfed?"
- `S0122L01U2` wela i di nes ymlaen / I’ll see you later → use S0122L03U03 "wela i di nes ymlaen"
- `S0124L01U2` wyt ti’n barod i fynd? / are you ready to go? → build S0125L01B07 "wyt ti’n barod i fynd?"
- `S0126L01U1` mae rhai pobl yn moyn aros / some people want to wait → build S0126L02B05 "mae rhai pobl yn moyn aros"
- `S0131L01U1` mae’n bosib / it’s possible → lego S0131L01 "mae’n bosib"
- `S0139L01B1` maen nhw / they are → lego S0139L01 "maen nhw"
- `S0139L01U5` maen nhw dal yn y tŷ bwyta / they’re still in the restaurant → — · **dal**
- `S0140L01B1` maen nhw’n dishgwl / they look → lego S0140L01 "maen nhw’n dishgwl"
- `S0140L01U3` maen nhw’n dishgwl fel llond llaw go iawn / they look like a real handful → seed S0140 "maen nhw’n dishgwl fel llond llaw go iawn"
- `S0140L03U4` mae eich plant chi’n llond llaw go iawn / your children are a real handful → build S0147L01B02 "mae eich plant chi’n llond llaw go iawn"
- `S0141L02U2` pa mor hen yw e? / how old is he? → lego S1420L03 "pa mor hen yw e"; component S1420L03/c "pa mor hen yw e"
- `S0142L01U1` yr hynaf / the oldest → seed S0142 "yr hynaf"; lego S0142L01 "yr hynaf"
- `S0143L01U1` deg / ten → seed S0143 "deg"; lego S0143L01 "deg"
- `S0144L01U1` y llall / the other one → seed S0144 "y llall"; lego S0144L01 "y llall"
- `S0145L01U1` y ferch / the girl → seed S0145 "y ferch"; lego S0145L01 "y ferch"
- `S0146L01U1` pump / five → seed S0146 "pump"; lego S0146L01 "pump"
- `S0148L01U1` y bachgen ifanc / the young boy → seed S0148 "y bachgen ifanc"; lego S0148L01 "y bachgen ifanc"
- `S0149L01U1` pymtheg / fifteen → seed S0149 "pymtheg"; lego S0149L01 "pymtheg"

### Purple
- `S0150L02U1` oes ’da chi blant eich hunain? / have you got children yourselves? → seed S0150 "oes ’da chi blant eich hunain?"
- `S0151L02U1` un bachgen / one boy → lego S0151L02 "un bachgen"
- `S0153L02U3` dyna blant i chi / that’s children for you → lego S0153L02 "dyna blant i chi"
- `S0158L01U1` ein plant ni / our children → lego S0158L01 "ein plant ni"
- `S0159L01U1` merch / a daughter → lego S0159L01 "merch"
- `S0163L01U1` fel athrawes / as a teacher → lego S0163L01 "fel athrawes"
- `S0163L01U4` mae hi’n gweithio fel athrawes / she works as a teacher → seed S0163 "mae hi’n gweithio fel athrawes"
- `S0166L01U1` maen nhw’n tyfu lan mor glou, on’d ŷn nhw? / they grow up so quickly, don’t they? → use S0165L02U01 "maen nhw’n tyfu lan mor glou, on’d ŷn nhw?"; seed S0166 "maen nhw’n tyfu lan mor glou, on’d ŷn nhw?"
- `S0167L01U1` mae’n mynd heibio / it goes past → lego S0167L01 "mae’n mynd heibio"
- `S0178L01U1` dw i’n moyn hala llai o amser yn gweithio / I want to spend less time working → build S0186L01B03 "dw i’n moyn hala llai o amser yn gweithio"
- `S0178L01U4` llai o amser / less time → lego S0178L01 "llai o amser"
- `S0189L01U2` beth sy’n mynd i ddigwydd? / what’s going to happen? → lego S1012L03 "beth sy’n mynd i ddigwydd"
- `S0194L01U1` do’n ni ddim yn gwybod / we didn’t know → lego S0194L01 "do’n ni ddim yn gwybod"
- `S0209L01U4` dylen ni aros amdanyn nhw / we should wait for them → build S0210L01B01 "dylen ni aros amdanyn nhw"
- `S0212L02U1` dishgled o de / a cup of tea → lego S0212L02 "dishgled o de"
- `S0213L01U1` ga i nôl rhywbeth i chi? / can I get you something? → lego S0213L01 "ga i nôl rhywbeth i chi?"
- `S0215L02U1` llaeth gyda’ch coffi / milk with your coffee → lego S0215L02 "llaeth gyda’ch coffi"
- `S0215L02U3` o’ch chi’n moyn llaeth gyda’ch coffi / you wanted milk with your coffee → seed S0215 "o’ch chi’n moyn llaeth gyda’ch coffi"
- `S0218L03U4` yn gynnar yn y bore / early in the morning → lego S0218L03 "yn gynnar yn y bore"
- `S0220L02U4` rhywbryd / sometime → lego S0220L02 "rhywbryd"
- `S0222L01U5` dylet ti deimlo / you should feel → lego S0222L01 "dylet ti deimlo"
- `S0223L01U4` balch ohonot ti dy hunan / proud of yourself → lego S0223L01 "balch ohonot ti dy hunan"
- `S0224L02U1` dyna y peth gorau i’w wneud / that’s the best thing to do → near: build S0225L01B07 "dyna’r peth gorau i’w wneud"; near: build S0227L02B05 "dyna’r peth gorau i’w wneud"
- `S0229L01U4` ti’n cerdded i’r ysgol / you walk to school → build S0230L01B04 "ti’n cerdded i’r ysgol"
- `S0230L03U1` bydd yn ofalus / be careful → lego S0230L03 "bydd yn ofalus"
- `S0231L01U1` paid trio / don’t try → lego S0231L01 "paid trio"
- `S0232L01U1` dw i wastad yn hapus i siarad Cymraeg / I’m always happy to speak Welsh → seed S0232 "dw i wastad yn hapus i siarad Cymraeg"
- `S0235L02U1` fydden i ddim yn gwneud hynny / I wouldn’t do that → lego S0235L02 "fydden i ddim yn gwneud hynny"
- `S0242L02U1` be’ fyddet ti’n dweud? / what would you say? → lego S0242L02 "be’ fyddet ti’n dweud?"
- `S0245L01U1` awn ni gytre? / shall we go home? → seed S0245 "awn ni gytre?"
- `S0251L01U1` cyn gynted â phosib / as soon as possible → lego S0251L01 "cyn gynted â phosib"
- `S0255L01U1` dyna be’ ddwedest ti / that’s what you said → use S0153L02U02 "dyna be’ ddwedest ti"; seed S0255 "dyna be’ ddwedest ti"; lego S0255L01 "dyna be’ ddwedest ti"
- `S0258L01U1` cyn i chi fynd / before you go → lego S0258L01 "cyn i chi fynd"
- `S0276L03U1` wnaeth hi anghofio rhif fy ystafell / she forgot my room number → build S1464L04B01 "wnaeth hi anghofio rhif fy ystafell"
- `S0276L03U3` wnaeth hi anghofio neithiwr / she forgot last night → build S1464L04B03 "wnaeth hi anghofio neithiwr"
- `S0277L03U1` gofynna i iddi hi / I will ask her → lego S1177L01 "gofynna i iddi hi"; component S1177L01/c "gofynna i iddi hi"
- `S0278L02U1` gad i fi ei dwlid e / let me throw it → build S1466L02B01 "gad i fi ei dwlid e"
- `S0278L02U4` dw i’n moyn ei dwlid e / I want to throw it → build S1466L02B03 "dw i’n moyn ei dwlid e"
- `S0279L04U3` nag ŷn ni’n gallu dod / that we can’t come → build S1469L04B01 "nag ŷn ni’n gallu dod"

### Brown
- `S0284L01U5` dyw e ddim yn dost / he’s not ill → build S0286L04B03 "dyw e ddim yn dost"
- `S0284L02U3` ers ail ddiwrnod y gwyliau / since the second day of the holidays → build S0284L05B04 "ers ail ddiwrnod y gwyliau"
- `S0284L03U1` ma fe wedi bod yn dost / he’s been ill → build S0284L01B04 "ma fe wedi bod yn dost"; build S1477L02B01 "ma fe wedi bod yn dost"
- `S0285L02U2` dyna oedd y lleiaf / that was the least → build S0285L03B04 "dyna oedd y lleiaf"
- `S0285L03U1` dyna’r lleiaf / that’s the least → lego S1479L01 "dyna’r lleiaf"; component S1479L01/c "dyna’r lleiaf"
- `S0285L03U2` dyna’r lleiaf dw i’n moyn / that’s the least I want → build S1479L01B03 "dyna’r lleiaf dw i’n moyn"
- `S0286L03U1` ta beth, dyw e ddim yn bell / anyway, it’s not far → build S0286L01B04 "ta beth, dyw e ddim yn bell"
- `S0286L04U3` dyw e ddim yn bell / it’s not far → build S0286L01B02 "dyw e ddim yn bell"
- `S0289L01U1` dw i’n moyn her / I want a challenge → use S1484L02U05 "dw i’n moyn her"
- `S0290L07U1` llygaid crac / angry eyes → lego S0290L07 "llygaid crac"
- `S0292L03U1` dishgled o de / a cup of tea → lego S0212L02 "dishgled o de"; internal: S0212L02U1 "dishgled o de"
- `S0292L03U2` dishgled o goffi / a cup of coffee → build S0292L06B03 "dishgled o goffi"; lego S1623L01 "dishgled o goffi"; component S1623L01/c "dishgled o goffi"
- `S0292L03U3` dw i’n moyn dishgled o de / I want a cup of tea → build S0212L02B04 "dw i’n moyn dishgled o de"
- `S0293L01U3` pa un fydd i fi? / which one will be for me? → build S0294L01B02 "pa un fydd i fi?"
- `S0293L04U1` rhywbeth diddorol / something interesting → build S0032L02B07 "rhywbeth diddorol"
- `S0295L01U5` beth sy’n dod gyntaf? / what comes first? → build S0295L02B01 "beth sy’n dod gyntaf?"
- `S0295L02U4` y diwrnod cyntaf / the first day → component S1514L03/c "y diwrnod cyntaf"; component S1514L03C02 "y diwrnod cyntaf"
- `S0296L03U3` achos mae wir ots / because it really matters → build S1496L04B03 "achos mae wir ots"
- `S0298L02U2` ar ei ben ei hunan draw fanco / alone over there → build S1498L02B02 "ar ei ben ei hunan draw fanco"
- `S0298L05U1` tu fewn i’r siop / inside the shop → build S1498L04B01 "tu fewn i’r siop"
- `S0302L03U1` troi i’r chwith / to turn left → build S0302L04B01 "troi i’r chwith"; lego S1359L03 "troi i’r chwith"; component S1359L03/c "troi i’r chwith"; lego S1395L02 "troi i’r chwith"; component S1395L02/c "troi i’r chwith"
- `S0303L02U1` ond fy un i yw hwnna / but that one’s mine → build S1503L05B03 "ond fy un i yw hwnna"
- `S0303L03U1` mae’n gas ’da fi drafferth / I hate trouble → build S0303L04B03 "mae’n gas ’da fi drafferth"
- `S0304L01U1` dw i’n moyn rhedeg / I want to run → build S1353L02B02 "dw i’n moyn rhedeg"
- `S0305L03U2` ŷch chi’n byw ffor’ hyn? / do you live around here? → —; internal: S0305L02U5 "ŷch chi’n byw ffor’ hyn?"
- `S0305L05U3` symud i’r ddinas / to move to the city → build S0305L06B02 "symud i’r ddinas"
- `S0307L02U2` rhywle ffor’ hyn / somewhere around here → build S1510L03B01 "rhywle ffor’ hyn"
- `S0307L02U5` rhywle diogel / somewhere safe → build S0307L03B02 "rhywle diogel"
- `S0307L04U1` mae hi ’di mynd / she has gone → lego S1510L01 "mae hi ’di mynd"; component S1510L01/c "mae hi ’di mynd"
- `S0309L05U1` ar agor / open → lego S0309L05 "ar agor"; component S1512L02/c "ar agor"; component S1512L02C03 "ar agor"
- `S0310L04U3` lan a lawr / up and down → —; internal: S0310L03U5 "lan a lawr"
- `S0311L02U3` ar y diwrnod cyntaf / on the first day → lego S1514L03 "ar y diwrnod cyntaf"
- `S0311L03U3` ffeindies i’r siop / I found the shop → build S1514L01B01 "ffeindies i’r siop"
- `S0312L01U1` y ddau ohonyn nhw / both of them → lego S0312L01 "y ddau ohonyn nhw"; lego S1516L01 "y ddau ohonyn nhw"; component S1516L01/c "y ddau ohonyn nhw"
- `S0312L02U5` daeth y ddau ohonyn nhw / they both came → —; internal: S0312L01U2 "daeth y ddau ohonyn nhw"
- `S0312L03U2` byw ar eu pennau eu hunain / to live on their own → build S1516L03B02 "byw ar eu pennau eu hunain"
- `S0312L04U4` gadewon nhw gyda’i gilydd / they left together → build S0312L05B02 "gadewon nhw gyda’i gilydd"
- `S0313L02U2` fy hunan / myself → lego S0313L02 "fy hunan"; lego S1518L03 "fy hunan"; component S1518L03/c "fy hunan"
- `S0313L04U1` yr un peth / the same thing → lego S0117L01 "yr un peth"; lego S1243L03 "yr un peth"; component S1243L03/c "yr un peth"; internal: S0117L01B1 "yr un peth"
- `S0316L01U1` dw i’n ofni / I’m afraid → lego S1183L01 "dw i’n ofni"; component S1183L01/c "dw i’n ofni"; lego S1521L01 "dw i’n ofni"; component S1521L01/c "dw i’n ofni"
- `S0317L04U1` dweud y gwir / to tell the truth → lego S1522L04 "dweud y gwir"; component S1522L04/c "dweud y gwir"
- `S0317L05U5` esgus twp / a stupid excuse → —; internal: S0317L03U3 "esgus twp"
- `S0318L02U5` na i dy alw di heno / I’ll call you tonight → build S1524L02B03 "na i dy alw di heno"
- `S0318L03U1` pedair munud / four minutes → lego S0318L03 "pedair munud"; lego S1524L06 "pedair munud"; component S1524L06/c "pedair munud"
- `S0318L04U4` mhen tair munud / in three minutes → build S0318L05B03 "mhen tair munud"
- `S0319L01U4` dw i’n cael hi’n ddiddorol / I find it interesting → build S1526L01B02 "dw i’n cael hi’n ddiddorol"
- `S0319L02U2` anodd credu / hard to believe → lego S0319L02 "anodd credu"; lego S1526L02 "anodd credu"; component S1526L02/c "anodd credu"
- `S0319L03U1` dyfalu / to guess → lego S0319L03 "dyfalu"; lego S1012L02 "dyfalu"; lego S1526L04 "dyfalu"; lego S1527L01 "dyfalu"
- `S0319L06U1` stori doniol / a funny story → —; internal: S0319L04U3 "stori ddoniol"
- `S0320L01U1` mwy na thebyg / probably → lego S0320L01 "mwy na thebyg"; lego S1528L01 "mwy na thebyg"; component S1528L01/c "mwy na thebyg"; lego S1613L01 "mwy na thebyg"; component S1613L01/c "mwy na thebyg"
- `S0322L05U1` ennill y gêm / to win the game → build S0322L01B01 "ennill y gêm"; build S1531L04B01 "ennill y gêm"
- `S0323L01U1` pob gair / every word → lego S0323L01 "pob gair"; near: lego S1533L03 "bob gair"; near: component S1533L03/c "bob gair"
- `S0323L03U3` gwrando ar bob gair / to listen to every word → build S0323L01B02 "gwrando ar bob gair"; build S1533L03B01 "gwrando ar bob gair"
- `S0324L01U1` addewid / a promise → lego S0324L01 "addewid"; lego S1535L02 "addewid"
- `S0324L05U2` y swydd anghywir / the wrong job → build S0324L02B02 "y swydd anghywir"; lego S1535L05 "y swydd anghywir"; component S1535L05/c "y swydd anghywir"
- `S0327L01U1` sdim ots ’da fi / I don’t mind → lego S0327L01 "sdim ots ’da fi"; lego S1048L01 "sdim ots ’da fi"; component S1048L01/c "sdim ots ’da fi"; lego S1155L01 "sdim ots ’da fi"; component S1155L01/c "sdim ots ’da fi"; lego S1191L01 "sdim ots ’da fi"; component S1191L01/c "sdim ots ’da fi"; lego S1540L01 "sdim ots ’da fi"; component S1540L01/c "sdim ots ’da fi"
- `S0330L01U1` dy dro di / your turn → lego S0330L01 "dy dro di"; lego S1545L01 "dy dro di"; component S1545L01/c "dy dro di"
- `S0330L01U2` dy dro di nawr / your turn now → build S1545L01B01 "dy dro di nawr"
- `S0330L03U1` dillad glân / clean clothes → lego S0330L03 "dillad glân"; lego S1545L03 "dillad glân"; component S1545L03/c "dillad glân"
- `S0330L04U1` lan stâr / upstairs → lego S0330L04 "lan stâr"; lego S1545L04 "lan stâr"; component S1545L04/c "lan stâr"
- `S0333L03U1` eglwys fach / a small church → lego S0333L03 "eglwys fach"

### Black
- `S1489L02U2` dishgled gryf o goffi os gwelwch yn dda / a strong cup of coffee please → build S1489L03B01 "dishgled gryf o goffi os gwelwch yn dda"
- `S1650L01U1` esgusodwch fi, ŷch chi’n moyn mynd nawr? / excuse me, do you want to go now? → —; internal: S1643L01U1 "esgusodwch fi, ŷch chi’n moyn mynd nawr?"
- `S1651L01U1` esgusodwch fi, be’ ŷch chi’n meddwl? / excuse me, what do you think? → seed S1651 "esgusodwch fi, be’ ŷch chi’n meddwl?"; lego S1651L01 "esgusodwch fi, be’ ŷch chi’n meddwl?"; component S1651L01/c "esgusodwch fi, be’ ŷch chi’n meddwl?"
- `S1652L01U1` esgusodwch fi, be’ ŷch chi angen? / excuse me, what do you need? → seed S1652 "esgusodwch fi, be’ ŷch chi angen?"; lego S1652L01 "esgusodwch fi, be’ ŷch chi angen?"; component S1652L01/c "esgusodwch fi, be’ ŷch chi angen?"

## South gaps
- The South counts come from the 09:56 export and the branch draft files. Rows edited after that time are not covered, and I did not read the live database.
- The 11 applied rows using 'dal' (the S0007/S0008/S0021 'dal' LEGOs) are listed above. Whether South should keep 'dal' is a ruling for you.
- I did not check whether the published South page item numbering matches these ids exactly; it was recomputed the same way as #197/#205 review-page.cjs (B/U counters per LEGO).
