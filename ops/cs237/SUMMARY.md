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
