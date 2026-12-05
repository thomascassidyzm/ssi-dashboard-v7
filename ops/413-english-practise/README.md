# English pronunciation repair — #413

**Blocked on listening judgement.** Authenticated Command Surface reads of
`GET /api/review-page/state?id=ad739241` returned `answers: {}` and
`submitted_ts: null`. See `choice-status.json` for the latest time and complete
response. No candidate was selected, no word rule was added, no TTS was bought
and no recording or course row was changed.

Assumption: this inventory covers the five courses named in the handoff;
Welsh North and South mean `cym_nv2_for_eng` and `cym_sv2_for_eng`.

The audition remains [the existing listening page](https://watson.saysomethingin.app/k/eAc-mzEeFQ5QqYPr1zxm_v/d/ad739241).
Its source is commit `c77faf273` on
`origin/cs/411-ssi-audio-retry-of-361-ap-astra-`. Read its README, manifest,
ledger, progress and runner with `git show`; do not render another audition.
A is IPA, B is `practice`/`practicing`, C is `prak-tiss`/`prak-tiss-ing`.
The earlier implementation preference for B is not a listener verdict.
All three audition source rows still match the refreshed Spanish text and IDs.

## Refreshed live inventory

Popty GET responses completed on 5 December 2026, 14:06–14:07 UTC. Every read
uses `http://localhost:3470`; no direct database client or nightly copy was
used. Spain and Mexico initially returned HTTP 500, `canceling statement due
to statement timeout`; each succeeded on one subsequent sequential read.
The other three reads succeeded first time. `reads.json` records sources,
response hashes, sizes and completion times. `inventory.json` preserves every
matching slot, its exact text, row ID, linked ID, version, status and timestamp.

| Course | British-spelling slots | Distinct linked IDs within course | Missing audio | practise | practising |
| --- | ---: | ---: | ---: | ---: | ---: |
| Spanish Spain | 422 | 419 | 0 | 393 | 29 |
| Spanish Mexico | 217 | 210 | 0 | 202 | 15 |
| German | 85 | 78 | 0 | 85 | 0 |
| Welsh North v2 | 211 | 211 | 0 | 207 | 4 |
| Welsh South v2 | 329 | 323 | 5 | 329 | 0 |
| Total slots / globally distinct IDs | **1,264** | **1,151** | **5** | **1,216** | **48** |

These are word occurrences in known-side seed/LEGO/phrase slots, across all
statuses, not confirmed faulty recordings or evidence of provider/voice.
The five silent slots are draft Welsh South rows: three LEGOs and two phrases.
They cannot be repaired using `replaceAudioId` and are outside a replacement
queue. Counts do not cover every English intro, pod or other course.

No `practises` or `practised` appeared in these five courses. The broader
spelling scan also found 36 `practice` slots and six `practicing` slots; they
are recorded separately, not silently added to the British-verb repair scope.
Neither `practices` nor `practiced` appeared. The two auditioned forms cover
the observed British verb inflections in this scope.

Deduplicate **across courses**, not just within each course: 82 IDs serve
multiple matching slots, and 80 of those span courses. Twenty-five shared IDs
have differing exact text: 24 differ only by case; the remaining difference
also disappears after apostrophe/punctuation normalisation. This is diagnostic
only: the inventory retains exact differences, and none is approved for
replacement. Resolve the owning course and recorded text before a request;
the render route refuses `WRONG_COURSE` when a shared ID belongs elsewhere.

## Concrete repair plan once a verdict exists

1. Re-read the authenticated review state. Record the listener's actual
   choices and exact chosen transcript for each form and voice. Conflicting
   choices need resolution before a language-wide rule. No playback check or
   speech-to-text result establishes the vowel.
2. Add only the justified English word entries in
   `services/shared/pronunciation-overrides.cjs`, with **each entry's own
   `since`** at its activation. Preserve the shared English timestamp and
   Sarah, risotto and Frisian entries. Keep stored British spelling unchanged.
   Test whole-word/case/inflection handling, provider isolation and reuse
   cut-offs, including the existing English fixes.
3. Obtain the authorised house landing for the selected rule. This branch is
   not authorised for main merge, deployment or shared-service restart. Prove
   that the actual TTS service is running the chosen rule before spending;
   the production API health build alone is not that proof. The provider
   substitution is in `services/tts-service.cjs`, not necessarily the
   `spoken` string echoed by the higher-level render route.
4. Refresh every course before planning and before every batch. Group by
   audio ID across courses; compare all contributing slots' IDs, exact text,
   versions and pointers. Resolve clip owner, role, recorded text, voice,
   provider, origin, revision and current S3 key through authorised Popty
   reads. Human recordings, unknown metadata and incompatible text are held.
   Inventory presentation IDs are leads only: their actual transcripts and
   any associated drills must be inspected separately.
5. POST through `/api/audio/render` with `replaceAudioId`, stored text and the
   clip's owning course/role. Do not send explicit `spokenText`: it can leave
   a `clip_spoken_text` verdict that prevents reuse under its stored text
   (see `ops/fry-build/frisian-273-cues.cjs`). Pin the verified existing
   `voiceId`, then verify it again in the result. The current rerender route
   normally preserves the row's voice, but `approvedCastMove` can switch it
   to the course cast following `VOICE_POLICY` when an approval is present
   and no voice was named. A named voice disables that fallback. Do not use
   this repair to recast old recordings.
6. Use small batches under the real daily cap; record refusals and stop on
   genuine spending/permission holds. A request timeout is not proof of no
   render: reconcile keys/revisions before retrying. Record before/after S3
   keys and revisions, exact selected transcript, original/result voice,
   affected slots, spend and request identity. Preserve old S3 objects.
   Any drill is cut from its full take, never voiced separately.
7. Fetch the current served URL after replacement and verify the actual
   bytes, duration and pronunciation. Check the course pointers and changed
   revision, not just a successful render response or an old saved URL.

## Explicit gaps

- No listener judgement, selected transcript, rule change or activation.
- No batch attempted: **0 renders, 0 characters, 0 replacements** in #413.
- Clip metadata is not established by seed rows or current casting. The
  repair-preview GET for the first audition clip returned `Authentication
  required` with both the named read identity and the unchanged committed
  default agent signing client. See `metadata-access.json`. No privileged
  identity was borrowed and no database fallback was used. Resolve access to
  a suitable Popty metadata read before finalising a voice-preserving queue.
- No authoritative owner/voice/provider/revision inventory, confirmed faulty
  count, complete presentation/pod/drill inventory, or served replacement
  verification. The 1,151 IDs are candidates, not an executable batch size.

## Offline validation

`inventory.cjs` only analyses saved Popty JSON: it has no network or database
access. It rejects error bodies, mismatched courses/counts, missing nesting
and duplicate slot identities. It distinguishes slots, occurrences, silence,
inflections and cross-course shared IDs.

Run `node --test ops/413-english-practise/inventory.test.cjs` (three tests pass).
To analyse new GET responses:
`node ops/413-english-practise/inventory.cjs spa_for_eng=/path/to/spain.json ...`.
The complete raw seed responses were temporary; the matching rows and source
hashes are retained in this commit. Refresh through Popty rather than trying
to use these evidence rows as a future live pre-check.
