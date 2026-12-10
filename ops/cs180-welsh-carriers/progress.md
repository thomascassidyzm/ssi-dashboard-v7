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

2026-12-10 (#182): both fills had died at the earlier turn's teardown (logs end 00:55; North 37 ok, South 912 ok, zero failures). Relaunched unchanged as systemd units cs-long-keep-182-fill-n (intro only) and cs-long-keep-182-fill-s (known+intro); summaries to ~/ssi-evidence/cs180/fill2-{n,s}.log. Fill-only, so a rerun is idempotent.

2026-12-10 01:31Z (#182): fills restarted 3 more times, each cut short by Popty deploy restarts; last units stopped externally 01:30. Emergency job 190 (hotfix 23ff66afd, its own fills) now owns Welsh v2 intros — no further runs from here. Blocked: S1087L02 (no Welsh take).
