# cs #344·AQ — spa_mx_for_eng S0630 "puedo tomar" as questions + four re-voice grants

## Item A (Kai YES 7 Dec 09:35Z) — APPLIED
Seed 630 is a question ("¿Puedo tomar algo de beber, por favor?"), so the LEGO follows it as a question (precedent #626·I).
- Text, event **b92cff8d** (`batch-apply.json`, undo in Popty's undo file): S0630L01 + B01 `can I have? | ¿puedo tomar?`;
  C01 known `can I`; U02 `do you think I can have something to drink? | ¿crees que puedo tomar algo de beber?`;
  U03 `can't I have anything to drink? | ¿no puedo tomar nada de beber?`; U04 `can I have a coffee now? | ¿puedo tomar un café ahora?`.
  U01/U05 were already questions; B02/B03 (`I can't have`, `yes, I can have`) are build-up pieces, left as they were.
- Renders (`render.cjs`, course voice, `renders-real.jsonl`): 11 new renders, 299 chars, plus 2 library clips (C01 known 09c4cd2a, U04 known 78cc7dee).
  LEGO known "can I have?" only existed as retired xAI clips (eng_for_mar/eng_for_tam) → EXISTS_IN_LANGUAGE; rendered once in
  Tom-006 under Kai's grant token (clip 69b8cba9).
- Intro: `The Spanish for: 'can I have?', for example when asking for food or drink, is:` → clip 1b31ad98, 100 chars, linked by the route
  (events cf95a186 / 8e037411). ROUTE FINDING: the intro splice path (`audio-render-entry.cjs`, spliceIntro before the dryRun return)
  ignores `--dry-run`; the dry call rendered and spent the 100 chars.
- Links, event **202441b6** (`links-apply.json`). Read back: every S0630 row has its planned text, 0 silent slots.
- Total Item A: **399 chars**. Listen (UNHEARD): `listen-page.url`.

## Item B — nothing to do, 0 chars (`item-b-ledger.json`)
- Q198 spa_for_zho S0256L01U04: all 3 slots already filled by #341·AO.
- Q195 S0374L01U11 / S0521L05U12 / S0569L04U13: filled by #330·AO (event 81e6e83a).
- Q194: spa_for_zho has 0 silent slots course-wide (#327·AO + #341).
- Q193 27 spa_mx rows (seed 94/95/116): 0 silent; all 27 known clips are the Tom-006 library clip for their text.
- Unrelated: deu_for_eng has 7 silent slots outside any grant (S0618L02B01/U03/U10 known; S0643L01U01 + S0659L01U01 t1/t2).
