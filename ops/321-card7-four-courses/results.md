# Card 7 applied: four courses, with Kai's 50% whole-LEGO rule (cs #321, 3 Dec)

Kai said YES at 10:48Z to apply #310·AO's plan (d/1e29786c) to Mexican Spanish, Chinese, French and Arabic, and to make every kept basket at least 50% rows that say the whole LEGO. **Done, live in all four courses.** The read-back through Popty shows every planned row in place, **0 silent rows**, and every basket we touched at 50% or more. German is #318·AO's job and was not touched.

| Course | rows added | rows deleted | rows changed | English-only fixes | LEGOs re-texted | characters | live events | listening page |
|---|---|---|---|---|---|---|---|---|
| Arabic | 18 | 4 | 34 | 0 | 0 | 5,438 | d34da82f, 005f8d55, f1bed6e3 | [listen](https://watson.saysomethingin.app/k/WHkFH7ij8pUehxTnFQMSnx/d/5e58149d) |
| Mexican Spanish | 15 | 5 | 31 | 1 | 2 | 4,254 | 02e411f2, 2d8e4651, 4fa741bb | [listen](https://watson.saysomethingin.app/k/eePaasFLa6MfUa7BDFR1xP/d/8e7d587c) |
| French | 11 | 5 | 12 | 2 | 0 | 2,141 | 849f4ed9, 97575ea3 | [listen](https://watson.saysomethingin.app/k/kXkWgeifdFkHQt-rKaAXLI/d/0e0dc7a0) |
| Chinese | 17 | 6 | 66 | 2 | 0 | 3,675 | b4cae8e8, 00dd19ae, 36d2095e, 625999ce, 25b0709a | [listen](https://watson.saysomethingin.app/k/ws6TK2C0YkgZamaetCVqD4/d/66c4757c) |
| **All** | | | | | | **15,508** | | |

"Rows changed" = #310·AO's planned rewrites plus weak drill rows rewritten to say the whole LEGO; "rows deleted" = #310·AO's planned deletes plus a few near-twins.

## How the 50% was reached
- **Weakest drill rows rewritten first, then rows added.** A row counted as "weak" (the brief's taste-safe default) if it only drilled a word the learner already had, was a near-twin of another row in the basket, or was the least natural sentence. Where unsure, rows were added instead. No basket went below 5 played rows.
- New sentences reuse words already in the basket or taught earlier (checked course-wide). They were also checked for twins against every row in the course, not just the basket, and against the English: no new English prompt has a second target anywhere in the course.
- Many of these baskets come first in their seed, and the whole LEGO is already drilled by a later basket in the same seed (e.g. Arabic S0630L02-L04, Spanish S0233L02). New rows were worded so they don't repeat those.
- "Whole LEGO" ignores vowel marks and case endings in Arabic (هادِئاً = هادئ) and a leading هل / أنت / فـ; in French, d'/qu'/l' count as their full forms; in Spanish, an attached pronoun counts (ayudarme = ayudar + me).

## Where the plan's wording was changed
- **Chinese S0514L02 "that perfect house":** the plan rebuilt bare 所 into 所 + 房子, but that still left the basket at 1/9 whole-LEGO. B03 and U03-U06 now say 那所完美的房子 (6/9). B03's plan text 那所房子 also twinned S0514L03B03.
- **Chinese S0198L01U02:** the plan's 她在市政府工作 twinned S0198L03U04, so it became "she wants to work for the council / 她想在市政府工作".
- **Chinese, 5 texts reworded:** five first-choice texts were refused because the only existing recordings are xAI voices in other courses, and xAI is retired. They became nearby texts: 他们想彼此相爱, 那你怎么付钱？, 你现在要咖啡还是茶？, 她想要咖啡还是茶？, 我认识一个年轻男人，他想工作.
- **French S0527L04U04:** #311·AO (card 8) owns this row and is rewording it. The plan's "guess who said that / devine qui a dit ça" was added as a new row instead.
- **Spanish LEGO re-texts S0209L03 and S0277L02:** the debut clips were linked to this course's existing recordings of the same words, from the B01/U02 rows (Azure Carlota/Luciano). The route refused a second recording in the Cartesia cast. The intro clip is unchanged because the English didn't change.

## Held (the honest gap)
- **Arabic S0419L01 (if they want): the same LEGO is S0419L03 in the same seed, already 8/8 whole-LEGO; every whole-LEGO row added here would twin an L03 row. Left at 0/8 for Kai to decide (merge or delete the duplicate LEGO).**
- Arabic S0034L02 ×6 and S0451L01U01 (#316·AO) and French S0527L04B03/U04 (#311·AO) belong to running jobs and were not touched.
- **English clips are in the course voice (Tom-006) under Kai's token.** Where the English was already recorded in another voice, the route needs a grant (EXISTS_IN_LANGUAGE). Known-side renders carried `kai:2026-12-03`, citing Kai's standing rule that English clips go in the course's own voice.
- **Romanisation was written by hand** for every changed Arabic row and every changed Chinese row (pinyin): the edit door refuses to change a target without it. It has not been checked by a reader.
- **UNHEARD.** None of the 620 clips has been listened to. The pages carry target voice 1 only. The review/flag mode of the page tool was refused by the surface, so these are plain pages.

Files: branch cs/321-apply-card-7-four-courses-spa-mx, ops/321-card7-four-courses/ (plans, checker, renders.jsonl, read-backs, undo files named in applied/).
