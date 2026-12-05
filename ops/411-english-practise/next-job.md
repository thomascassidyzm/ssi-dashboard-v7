# English pronunciation repair, item 2 — continuation of #411·AP

Original audio brief: English known-side Cartesia says practising/practise as
pract-eye-zing (#359·AP; historical 386 + 543 figures). Render three variants
of a few affected lines as a small listening page; then add the English
WORD_RULES entry in services/shared/pronunciation-overrides.cjs for the best
and batch re-record. #411·AP completed the listening-page item. Do not repeat
the audition. This continuation is selection, the word rule and the resulting
batch repair; those share the exact chosen transcript and should stay together.

Read ops/411-english-practise/README.md, manifest.json, ledger.json and
progress.md from branch cs/411-ssi-audio-retry-of-361-ap-astra- (fetch and use
git show if absent from your checkout; never clone another full tree).
The evidence is committed and pushed there, with the actual audio files.

Listening page:
https://watson.saysomethingin.app/k/eAc-mzEeFQ5QqYPr1zxm_v/d/ad739241

Check the real answers via authenticated Command Surface
GET /api/review-page/state?id=ad739241. There was no listener verdict at handoff.
Three Spanish lines cover bare practise, practise in a full sentence, and
practising. Both Tom-006 and Charlotte have A=IPA, B=practice/practicing,
C=prak-tiss/prak-tiss-ing, always in that order. 18 trial clips, 656 characters.
The page also preserves the three actual linked recordings from 5 December.
Media playback verification is not a pronunciation judgement. Never fabricate
a listener's choice or use a speech-to-text transcript as proof of the vowel.
If no listening judgement is available, report that explicit gap; do independent
inventory/planning work, but do not choose a supposed winner from theory.

Build on #273·AL: English WORD_RULES already has Sarah, risotto and Frisian.
Frisian has its own `since`. Give each new word entry its own activation time;
do not move the shared English timestamp and invalidate the other fixes. Keep
stored British spelling unchanged. Establish the required inflections from
live rows; the audition only covered practise and practising, not every form.

Refresh the live inventory through Popty before planning the batch. The
historical 386 figure is not reliable (its published subtotals add to 383);
543 was October Welsh text rows, not confirmed faulty recordings. #411 found
422 Spanish Spain slots linked to 419 IDs, and 211 Welsh North v2 slots/IDs.
These are word occurrences, not confirmed faults or proof of voice/provider.
An initial multi-course read stopped on Spanish Spain's HTTP 500; Spain then
succeeded on retry. No completed inventories were obtained for German,
Spanish Mexico or Welsh South. Do not substitute the nightly database copy
for live missing reads.

Live Spanish casting names Tom-006 as the known voice and Charlotte as the
presentation voice. Preserve each existing clip's voice on re-record. Recheck
slots/text/IDs before every batch, deduplicate shared clip IDs, preserve old
S3 objects and record before/after keys and revisions. Prefer the existing
Popty render route with replaceAudioId and the deployed word rule, without
explicit spokenText (see ops/fry-build/frisian-273-cues.cjs for the reuse issue).
Observe daily caps and genuine refusals. Drill audio, if involved, is cut from
the full take, never separately voiced. Verify the clips actually served.

Tom's hard rule: nothing you write connects to the shared SSi database, even
read-only. Only Popty HTTP at localhost:3470, committed shared services/helpers,
or existing tools run unchanged from base. No psql, scratch SQL, Supabase REST
curl or hand-written database clients. A missing tool must be built, tested
and landed properly, or reported as an explicit gap.

Work in your private branch; commit and push. No main merge or deployment was
authorised in #411's brief. If activating the rule needs a house landing, use
the established authorised route; do not restart the shared checkout or bypass
a hold. Do not batch until the selected rule is active at the actual TTS door.
End with the exact branch, merge/deploy state, remaining gaps and real counts.
Do not post to the forum or message Deborah/Kai without explicit instructions.
