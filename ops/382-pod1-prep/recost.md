# Pod 1 231 switch: which of the 28 can go next, and what it costs (cs #382·AN m5, 1 Dec)

**Headline: 0 of 28 pass the switchover today. Planned new audio is about 51,000 characters in total, two voices only. The shared English set costs 0. The only English that costs anything is the 5 lines per course that name the language being learnt (about 10,000 characters across 17 courses).** Nothing was applied, rendered or linked. 0 characters spent.

How this was read:
- **Verdicts:** read live at 18:18Z. Popty's own switchover dry run (`POST /api/admin/pods/:course/switchover`, no `apply`) ran on all 28. Popty had just restarted onto main 9c0f52531, which carries #382's rule that a draft approved by the verifier is settled.
- **Costs:** from #389's two-voice planner (`tools/pods/pod-cast-planner.cjs`, unchanged), run over all 28 on the nightly QA copy (1 Dec 03:30Z). Each line uses the shared clip first, then a library clip in the planned voice, and is rendered only if neither exists.

## Per course

"New chars" is the planner's render count for the non-English side(s). "Naming lines" is the 5 English lines that name the language (canon lines 33, 94, 95, 221, 226). Every other English line is already in the shared set.

| course | new chars, non-English | naming lines (English) | passes now | what blocks it (live) |
|---|---|---|---|---|
| bul_for_eng | 52 | 602 | N | 1 line no audio · 3 split slots |
| cat_for_eng | 65* | 590 | N | 8 lines no audio · 5 split slots · not bound to the Catalan pod text |
| dan_for_eng | 6,098 | 584 | N | 1 line no audio · 4 split slots |
| ell_for_eng | 83 | 578 | N | 3 no audio · 1 split slot |
| est_for_eng | 319 | 596 | N | 4 no audio · 1 split slot |
| fas_for_eng | 173 | 590 | N | 6 no audio · 1 split slot |
| heb_for_eng | 83 | 584 | N | 2 no audio · 2 split slots |
| hye_for_eng | 169 | 596 | N | 3 no audio · 2 split slots |
| lav_for_eng | 61 | 590 | N | 2 no audio · 1 split slot |
| lit_for_eng | 112 | 608 | N | 3 no audio · 6 split slots |
| nep_for_eng | 435 | 584 | N | 12 no audio · 1 split slot |
| nor_for_eng | 53 | 602 | N | 1 no audio · 3 split slots |
| pol_for_eng | 3,268† | 584 | N | 1 split slot only (no audio holes) |
| swa_for_eng | 401 | 590 | N | 10 no audio · 2 split slots |
| tha_for_eng | 2,897† | 572 | N | 1 split slot only (no audio holes) |
| tur_for_eng | 6,280 | 590 | N | 5 no audio · 1 split slot |
| ukr_for_eng | 213 | 602 | N | 5 no audio · 2 split slots |
| cat_for_spa | 247 Catalan + 597 Spanish naming + shared Spanish‡ | – | N | 3 drafts held (Learner gender) · no audio 231/231 · uncast · 1 duplicate text |
| eus_for_spa | 0 Basque + 597 Spanish naming + shared Spanish‡ | – | N | no audio 231/231 · uncast · 2 lines off the Basque pod text |
| spa_for_jpn | shared Spanish‡ · 0 Japanese | – | N | no audio 231/231 · uncast · 2 lines off the Spanish pod text |
| zho_for_jpn | 980 Chinese§ · 0 Japanese | – | N | no audio 231/231 · uncast · 2 lines off the Chinese pod text |
| eng_for_ara | 622 Arabic | 0 | N | no audio 231/231 · uncast · 2 English lines off canon |
| eng_for_hin | 10,072 Hindi | 0 | N | no audio 231/231 · uncast · 2 English lines off canon |
| eng_for_ita | 784 Italian | 0 | N | 6 lines no Italian audio · uncast · 2 English lines off canon |
| eng_for_kor | 2,135 Korean | 0 | N | no audio 231/231 · uncast · 2 English lines off canon |
| eng_for_por | 552 Portuguese | 0 | N | 20 lines no Portuguese audio · uncast · 2 English lines off canon |
| eng_for_spa | shared Spanish‡ | 0 | N | live cast is set and all audio is present. Blocked only by 2 English lines off canon + 1 duplicate text |
| eng_for_zho | 2,865 Chinese | 0 | N | no audio 231/231 · uncast · 2 English lines off canon |

**Totals.** Simply adding up the planner's numbers gives 53,515. Counting the shared Spanish set once instead of four times takes off 2,445, leaving **≈51,070**. That is 10,042 English naming-line characters and ≈41,000 non-English. The Chinese overlap (§) may take off up to 980 more. Planned free links: 280,261 characters from the shared set and 27,409 from other library clips.

- ‡ **The shared Spanish set is 815 characters, paid once.** That is 18 lines in scenes 8, 9, 16, 17 and 21. They are re-voiced so each character is the same sex in Spanish as in English (Bar Customer 2, Diner 2, Staff, Interlocutor become women; Narrator 2 becomes a man). This is Kai's open Y/N from #389 (/d/f70e321a), **not resolved here**. If Kai says no, it is 0 and those 4 courses keep the mixed sexes.
- § zho_for_jpn's 64 Chinese lines are in the same voice (Cartesia 16212f18) as lines eng_for_zho also renders. The render route checks the library first, so whichever course goes second probably pays nothing. The texts were not compared line by line here. It also keeps the xAI Chinese voice 33g9t0jl for 25 groups, all of whose lines already exist. Nothing new is rendered in xAI.
- † pol and tha have no audio holes. Their current cast already passes the switchover's cast gate. The planner's 3,268 / 2,897 is the cost of re-voicing the male half off the existing xAI voice. The planner shows that it does this but not why. So the minimum to switch these two is **0 audio characters**: just the split-slot fix. Treat † as Kai's choice. dan and tur do have holes, so their re-voice is needed under Kai's xAI rule (no new xAI lines; recast a character whose lines need re-recording).
- \* cat_for_eng may cost more than shown. Live has 8 lines without audio, but the planner (on the 03:30 copy, before #382's 8 Catalan text fixes) prices only 2. Allow about 6 more lines. The same 8 Catalan fixes also touch cat_for_spa's twin lines.

## What unblocks the rest, by blocker

1. **Split slots (all 17 `*_for_eng`, 37 slots, 1–6 per pod). This needs a code fix before anything else.** The switchover still finds slots that are byte-identical to the old pod-1 where the text changed (e.g. bul SC4-S2 `sentence_known_audio_ids`, SC12-S1 `sentence_audio_ids`/`takeg_audio_ids`). But `repair-split-array-inheritance.cjs` (dry run, live, bul) reports "rows needing repair 0". **The two tools disagree.** The repair tool needs to use the switchover's own finder (`split-audio-inheritance.cjs`), then a re-run with `--apply` on each pod. No audio is spent, because the slots fall back to the whole-turn clip.
2. **Audio holes (15 of the 17, plus 6 eng_for_ita and 20 eng_for_por lines).** Render through `/api/audio/render` at the per-course figures above, after the split fix. pol and tha have none.
3. **Cast (cat_for_spa, eus_for_spa, spa_for_jpn, zho_for_jpn and the eng_for_ ara/hin/ita/kor/por/zho courses).** The planner passes all 28 on two voices. Payloads are ready: post `pod.cast.set` to `/api/production/<course>/edit-batch`, then `link-clip`, then render the remainder. The 10 courses' payloads are in `ops/389-pod-cast/payloads/`. They must be re-planned on live before apply, because they were planned on the 03:30 copy.
4. **Two lines off the pod text (10 courses).** This is a text call on which wording wins. The English case covers 7 eng_for_ courses. eng_for_spa's lines are queued for #383·AN's `pod.line.words` writes tonight. eus, spa and zho_for_jpn's lines are in Basque, Spanish and Chinese.
5. **Duplicate text (eng_for_spa, cat_for_spa).** One sentence text appears twice across old and new canon, so the progress migration would be a guess. This needs one wording change or a manual mapping.
6. **cat_for_spa: 3 drafts held** on Learner gender (from #382). **cat_for_eng: bind** to the Catalan pod text (`bind-pod-text-to-language.cjs`). It became unbound after #382's 8 Catalan fixes.

## Gaps (not filled in from older pages)

- **Costs come from the 03:30Z QA copy.** They do not see #382's text fixes (17:35–17:50Z) or anything written live tonight (eng_for_spa's cast is already live). The 17 `*_for_eng` live hole counts match the planner except cat_for_eng (see \*).
- Why the planner re-voices pol and tha's male half is not established.
- The Chinese overlap (§) was inferred from position and voice, not from comparing texts.
- The planner wrote today's evidence JSON into the same folder #389 used (`~/ssi-evidence/…/pod-cast-planner-2v-2026-12-01`), so #389's earlier per-course files there were overwritten. My copy is in `~/ssi-evidence/ssi-dashboard-v7/ops/382-pod1-prep/planner-qa-copy-0330z/`. #389's committed payloads were not touched; mine went to scratch.

Raw output: `~/ssi-evidence/ssi-dashboard-v7/ops/382-pod1-prep/switchover-live-dryrun/` (28 live dry runs, `_blockers.txt`) and `…/planner-qa-copy-0330z/`.
