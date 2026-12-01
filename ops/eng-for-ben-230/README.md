# ops/eng-for-ben-230 — eng_for_ben S0211 re-gloss + seed-level fixes (cs #230, Kai, 1 Dec 2026)

`plan.json` is the whole change, one entry per row; `run.py` turns it into Popty calls (HTTP only, no database code):
`resolve` (library dry runs → `resolve.json`), `render <group>` (one render per missing clip → `renders.jsonl`),
`ops <group>` / `apply <group>` (edit-batch, undo kept in `undo-<group>.json`), `readback <group>`.
`rows-before.json` / `clips-of-seeds.json` are the live rows read before any write.

## Regenerates
`resolve.json` (re-run `resolve`), `ops-*.json`. **Does not regenerate:** `renders.jsonl`, `undo-*.json`, `readback-*.json`.

## Decisions (canon ids)
- S0211 (Kai Y 13:22Z): L02 → *didn't want to explain | ব্যাখ্যা করতে চায়নি* (P17), all **8** phrases under it (not 4) carried (O12),
  intro re-voiced with a চায়নি demo (O13). Seed Bengali untouched (no backshift in Bengali reported speech).
  Grammar: Bengali negates the past/perfect with -নি on the verb (খাইনি, দিইনি) — MSU *Basic Bangla* ch. 7.1,
  https://openbooks.lib.msu.edu/basicbangla/chapter/7-1-what-i-did-yesterday-and-last-week/ ; Thompson, *Negation patterns in Bengali* (SOAS),
  https://soas-repository.worktribe.com/output/415396/negation-patterns-in-bengali
- S0573: L02 re-cut to the seed's own words *makes the holidays very special | ছুটিকে খুব বিশেষ করে তোলে* (P17); its phrases
  gain খুব / "very" ("so special" never matched খুব); U01's Bengali IS the seed's, so it takes the seed's English and clips (ZUT);
  U03 "she said…" → "she knows…" because the English line exists only in other voices (EXISTS_IN_LANGUAGE).
- Clip choice: library (course voice) first; on EXISTS_IN_LANGUAGE reuse a clip of the same words in this course's own
  voices (cast Cartesia, else the course's legacy xAI voice for that side); only then one render.

## Held (plan entries kept, not applied)
- S0228: the clean cut is *that man | সেই লোকটা* + *has just started to practise speaking | সবে কথা বলার অনুশীলন শুরু করেছে*,
  but the second LEGO's English exists only in Azure Sonia (5 courses) → EXISTS_IN_LANGUAGE for both target voices; needs a
  re-record grant (or Kai's OK to link the Sonia clip as a tracked stopgap, A23).
- S0398: adding L03 *become more patient | আরও ধৈর্যশীল হতে* is a lego.insert on a released course → the edit door needs
  `tom_go` or a Kai-key `kai_go`; this job holds neither. Plan entries are ready; also হতে (known) needs a grant.
- S0501: live does not match the brief (S0501L01 *together* exists, not new); and all four LEGOs are mis-paired
  (*only could | পারতে*, *believe | বিশ্বাস করতে*) with a Bengali seed lacking "I" and "trust" — a whole-seed rework, beyond this job's price.

## Applied 1 Dec
- S0211: event b9a6022d (14:05Z), 10 rows, readback 0 empty, 783 chars (20 of them the 13:58Z clip, filed from S3 via adoptS3Key as 081000de).
- S0573: event b6d1a1f8 (14:09Z), 8 rows, readback 0 empty, 671 chars.
- Seed S0211 Bengali → চায়নি (Kai Y 13:27Z; reads naturally: Bengali past negative in reported speech), event 5717e459, known clip 44e8de03 (48 chars).
- Listening page (UNHEARD, 35 clips incl. seed): https://watson-1.tail4968cb.ts.net/d/6687e018 (supersedes d/5c0a94ad)

## Paid but unsaved — RESOLVED (filed 14:0xZ)
- 13:58Z known "ব্যাখ্যা করতে চায়নি" → S3 `mastered/FA5CB12F-87BC-4208-97AC-D560D58962B9.mp3`; the course_audio write hit a DB statement
  timeout. File with POST /api/audio/render {"adoptS3Key": that key, role known, same text}.
