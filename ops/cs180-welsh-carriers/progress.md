# Current state — emergency method change, 2026-12-10 01:03 UTC

Tom superseded stitching and sampling: every waiting v2 intro must be Cartesia Aran PRO, English-only “The Cymraeg for <English> is…”. The player supplies Welsh separately.

LIVE GAP: North 800, South 1,188 intros still missing. Zero new-method intros linked. One English cue rendered through the existing known-side TTS route for a pronunciation probe, audioId 54e23ba2-e6fd-45c3-aaef-7880b7559d6e. Its link dry run was refused VOICE_MISMATCH: presentation resolves to Charlotte, not Aran. No attempts were made to bypass this check. The old attested grant route is retired in Command Surface. No pronunciation-capable ear proxy was found; do not claim a listen check.

Stopped old South #115 fill PID 1128082; North's previous process had already ended after 38 links. Cancelled old-method queued continuation cad4d92d-d096-41ea-88b0-6c6fcdf91d64. South English gaps were 586 on the latest check; this separate work was interrupted to prevent the old fill reaching its obsolete stitched-intro stage.

Prepared service fix: exact two-course English presentation policy uses Aran PRO, explicit welshIntroCue validates the cue against the LEGO’s own English, and the normal render route files/links the presentation. Welsh target roles and v1 intros keep their current rules. No live service was edited/restarted or deployed.

Prepared API-only tool: node tools/course-copy/welsh-intro-cues.cjs --apply --parallel 4 --log /home/tomcassidy/ssi-evidence/cs180/emergency-fill.jsonl

DO NOT run against the current service: it cannot recognise welshIntroCue until the fix lands and loads. It reads fresh gaps, interleaves North/South, reports counts every 15 minutes, stops issuing work after any refusal and never appends Welsh audio. Existing filled intros are preserved; the 38 earlier stitched intros still include Welsh and are outside the waiting-only fill.

Validation: nine focused tests passed (cue text/scope, policy, normal-route request, existing-slot refusal); phase8 syntax check passed. Broader suites reported two failures outside the changed behaviour: an old “all other Welsh known slots blocked” assertion, and the deletion-source scanner flagging unchanged audio-store command-name strings. The repository TTS-door scanner also fails on 18 findings in unchanged files (job-hold/job-reserve proof tools, audio-render-batch and tts-spend-guard). The no-transcription-in-splits gate passes. No all-suite-pass claim.

Landing required before live fill. User explicitly specified no self-merge without a named route and no waiting on service restarts; branch prepared/pushed, no main merge or deployment performed. This is an explicit delivery gap, not a completed emergency.

---

## Earlier method — superseded

# Welsh v2 carrier recovery — cs180

2026-12-10. First item complete: missing shared English fragments extracted and registered through Popty. Builds reuse #210 human-intro infrastructure and #115 course-complete-fill unchanged. Prior /d/71093db3 read; no duplicate English fill started.

The shared English artist human_aran_eng was absent from the artist registry. Registered Aran/eng through add-recording. Popty selected eng_for_por as the library home (target1, English); these clips fill no course slots. Both dialects resolve the same English carriers; each uses its own Welsh target clip.

The first fragment submission was refused for insufficient tail margin. Retained the same cut inside measured silence and appended 200 ms silence; normal intake accepted it. No quality override was used. Source and resulting clip IDs and timings are in carriers.json.

Before: North 838 missing intros; South 1,188. South also had 789 missing English prompts at this check, with #115 actively filling them.

North fill started with the existing tool, --only intro --apply, PID 1326719. Logs and summary: /home/tomcassidy/ssi-evidence/cs180/fill-n.jsonl and fill-n.json. It remains running. South #115 fill was already running, PID 1128082; do not duplicate it. Its logs are /home/tomcassidy/ssi-evidence/cs115/fill-cym_sv2_for_eng.jsonl and .json.

Four North samples published: https://watson.saysomethingin.app/k/5TyIXGQaHtOqAT0PYNoh1E/d/14421242

First four response records are committed in first-four.json. HTTP 200, woven-spliced-clone, legoLinked=true, zero TTS characters spent by stitching. All four downloaded and decoded successfully as MP3.

GAP: no audible listening check available in this session. Waveform boundaries and intake acceptance do not establish that the speech sounds right. Full North/South completion is not yet verified. Continuation must monitor existing runs, assess samples audibly if capable, re-read completeness, and report remaining INTRO_WAITING reasons without assuming the carriers resolve missing English or Welsh takes.

The initial cuts and integration proof needed the same working detail. The bulk fill completion check is separable and is queued as the next job under the one-item rule.
