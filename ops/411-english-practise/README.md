# Practise / practising: listening comparison (#411·AP)

[Open the listening page](https://watson.saysomethingin.app/k/eAc-mzEeFQ5QqYPr1zxm_v/d/ad739241).

Three real Spanish-course lines, each with its current linked recording and
three candidate pronunciations in Tom-006 and Charlotte. The page has nine
cards: three current takes and six A/B/C comparisons. Each comparison plays
A, a 1.2-second pause, B, another pause, then C. It offers a saved choice per
comparison. A human pronunciation judgement is still outstanding.

## Candidate key

| Candidate | practise | practising |
| --- | --- | --- |
| A: Cartesia IPA | `<<ˈ|p|ɹ|æ|k|t|ɪ|s>>` | `<<ˈ|p|ɹ|æ|k|t|ɪ|s|ɪ|ŋ>>` |
| B: provider-only US spelling | `practice` | `practicing` |
| C: phonetic respelling | `prak-tiss` | `prak-tiss-ing` |

My implementation preference is B if the listening judgement confirms it: it
uses an ordinary spelling the model already knows. This is a hypothesis, not
an audible verdict. The course's stored British spelling remains unchanged.

## Evidence and scope

- `manifest.json`: exact source rows, linked clip IDs, voice IDs and candidate
  transcripts. All three texts and IDs matched the live Popty seed response.
- `ledger.json`: 18 successful trial responses, 656 provider characters spent,
  baseline object paths, media metadata/hashes, publications and the page URL.
- `clips/`: all 18 trials, three current snapshots and six A/B/C bundles.
- `review-items.json`: exact published page content. Candidate methods are
  hidden from its listeners; voice names and play order are shown.
- `verification.json` and `page-phone.png`: public page and media verification.
- `inventory.json`: matching live rows from Spanish Spain and Welsh North v2.
  It is an inventory of word occurrences, not a list of confirmed bad audio.

The live Spanish voice-config resolution on 5 December names **Tom-006** for
known-side prompts and **Charlotte** for presentation. Both were auditioned
because the English word rule applies across voices, including older takes.
The speaker identity of each archived current take was not established by
the API reads; the page deliberately labels it only as the current recording.

Spanish Spain has 422 matching seed/LEGO/phrase slots, 419 distinct linked IDs,
and no silent matching slots. Welsh North v2 has 211 slots and 211 linked IDs.
The initial multi-course read stopped on an HTTP 500 from Spanish Spain;
Spain succeeded on retry. No completed inventory was obtained for Spanish
Mexico, German or Welsh South: those remain an explicit gap. No alternative
database connection or stale database copy was substituted.

The earlier #359·AP report explicitly had not listened to any clip. Its 386
figure came from a nightly copy; its listed subtotals add to 383. The 543 Welsh
figure was an October count of text rows. Neither figure is a verified current
batch size. #361·AP failed without work. This job builds on #273·AL's existing
Frisian workflow, particularly its per-word `since` rather than resetting the
timestamp for every English override.

## Reproduction

`node ops/411-english-practise/audition.cjs render` resumes only successful
cached trials and stops on a recorded refusal. It invokes the unchanged
committed `tools/audio/render.cjs`, with `--trial --speed 1`, sequentially.
`page` downloads no additional TTS; it joins the saved clips and publishes
through Command Surface. A completed page is reused. There is no direct
database code, provider call, course replacement or rule change in this job.

To read the listening choices, use the authenticated Command Surface API:
`GET /api/review-page/state?id=ad739241`. Do not submit answers on behalf of a
listener. The next job's scope is in `next-job.md`.
