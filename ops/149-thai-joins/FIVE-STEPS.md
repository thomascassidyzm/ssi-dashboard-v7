# Pod 1 for Swedish, Turkish, Danish, Polish, Thai: exact steps

Written 31 Dec by #149, from saved files and code only. Nothing here has been run. Times come from #528 only.
This is `../nld/MONDAY-STEPS.md` with the differences below. Where this file is silent, the Dutch step applies word for word, with the course code, lists, counts, voices and `$R` folder of the course. Every Dutch stop rule applies.
Every step: run by a job that wrote none of the tools or files (never #149). Any result other than the one given = STOP, no retry, tell #528. Copy only: `pod-1-new-voices`. One course at a time, and none before the Dutch run is finished clean.

## Open points, with #528's rulings of 31 Dec. Do not start a course while one of its points is open
1. **Step A (Turkish, Danish, Polish, Thai): yes in principle**, held copies only, if #816 passes it. #816 (31 Dec, reading only): sound once R3 and step 7 are corrected; both are corrected below. Turkish first, end to end, read back, before the other three. Stored name stays 'Scene N <name>'.
2. **Label.** Learners do see it. The app must hide the leading 'Scene N ' on the label only. Lands after Friday's promotion, on #528's word. It must be LIVE before any of the four reaches learners.
3. **Thai: OPEN until the joins change is on Popty main** (806bf1e4504be026b977697d50701bad2ef5b32c, on top of a6ae10b9b; not merged). It lands Thursday 7 January about 15:00Z with the English recut, on #528's word. Both have #331's SAFE at the exact commits and are frozen. Still needed first: a trial plan and trial cut on saved Dutch and Swedish files in a separate folder (Dutch must come out exactly as Monday's did). No Thai copy, text save, recording or plan before that. The Sunday 3 January slot is cancelled. The Thai slot is Friday 8 January 08:00Z, on #528's word; first check all 82 joins again against that morning's copy.
   - The joins for all 74 lines are written down: `five/tha-joins/joins.json` (sha256 starts 53cec8c52213; it names all 142 lines once, 82 split and 60 whole: the 74, plus 8 whose text already shows its sentences, 42, 58, 76, 109, 120, 130, 131, 139; and the tools refuse a file that misses one), readable in `JOINS-74.md`, old clip ids in `joins-74.json`. 51 lines keep today's joins; 23 corrected lines have new ones: 3,7,9,13,14,38,56,57,67,68,73,77,79,83,85,117,119,121,132,133,135,137,141.
   - Checked on last night's copy (31 Dec 03:30Z): the old clip texts add up and the Thai and English counts match on 74 of 74.
   - The 23 were read against the new Thai and the English by a job that did not propose them (`READ-23.md`): 23 certain, 0 not certain. It was an AI reading text, not a native speaker.
   - Listen for two pauses in the takes: line 13 after สาราห์, line 14 before ตอนนี้.
   - KNOWN from 24 saved Thai clips (12 each voice, nightly copy of 31 December): Cartesia times Thai LETTER by letter, not by word. The cut now puts the letters back into words first. NOT KNOWN: how a space is timed, because none of the 24 has one; both likely ways are handled, and any other refuses the line (listed, not silent). So the first Thai line recorded on the copy is read before the rest, which wait for #528's word.
   - `joins.json` goes in the run's evidence folder, beside switch-plan.json, BEFORE the cut. Cut, plan and splice all read it there. Its sha256 is checked before each.
   - TEN lines have no Thai sentence clips but do have English ones: 12, 27, 28, 31, 43, 54, 84, 86, 99, 142 (found by #816). They play whole, and the plan empties their English sentence clips. Line 139 has 2 Thai and 4 English today; the joins file gives it 4 Thai, so it loses nothing.
   - Each of the 74 needs its real sentence count in Thai's approved-cast.json.
4. **English.** Linking approved clips that exist: yes, by 7b: dry run, two lines, then the rest, each on #528's word. Clips to record are all INSIDE the 400 / 28,854 already counted, none extra.
5. **Swedish five (33, 94, 95, 221, 226; 590 characters):** recorded in the FIRST TURKISH night, never 31 Dec. Same stops, 14,000 characters a night in all. The whole Swedish switch waits for them.
6. **Missing or old-voice English sentence clips:** #528 said yes on 31 Dec. The splice now has `recutEnglish` (aa94710e6d34203f04d3b9e23776a726fdefcd07, on top of the joins commit; SAFE from #331 and chosen by #528 on 31 Dec, frozen; not merged, tests not run, never run on a real line). It cuts a line's English pieces from that line's own new whole English recording, on held copies only, and never writes a target clip. Used in 7c. It lands Thursday 7 January about 15:00Z on #528's word. Until then the voice check rightly fails 4 Swedish, 35 Turkish, 40 Danish, 31 Polish and 33 Thai lines.
7. **One version of the tools:** a run needs both a6ae10b9b (--gender) and `check-approved-cast.cjs` (on main). No course before a6ae10b9b is on Popty main, due Monday 4 January.
8. **Danish, Polish and Thai have no held copy yet.** Copies and text saves need #528's word.

## The courses

### Swedish (`swe_for_eng`)
- Lines 231: Nils (m) 80, Freja (f) 151. English the same split: Tom-006 80, Charlotte 151.
- Voices: m Nils `8c889eba-5b31-4179-8fb2-37bbee22db64`, f Freja `bcdcad6d-4eb6-4a71-89fd-1ae2ce9f95d8`.
- Corrected lines, 24: 4, 10, 11, 38, 41, 44, 53, 54, 56, 59, 69, 70, 71, 78, 81, 97, 119, 127, 128, 140, 151, 162, 196, 197.
- Expected whole lines, 17: 4, 10, 11, 38, 41, 53, 54, 69, 70, 78, 95, 97, 119, 127, 140, 151, 162. Not corrected lines: 95.
- Uses `$G`. No first cast save.
- English, 29 Dec reading: 226 of 231 whole-line clips exist in the approved voice, 5 to record (590 characters): 33, 94, 95, 221, 226. Sentence clips on lines not going whole: 221 wanted, 4 do not exist (4 of them on lines whose whole clip is also missing).
- Row ids, texts, labels: `five/swe.json`. English clip per line: `five/swe-english.json`.

### Turkish (`tur_for_eng`)
- Lines 142: Taylan (m) 66, Leyla (f) 76. English the same split: Tom-006 66, Charlotte 76.
- Voices: m Taylan `c1cfee3d-532d-47f8-8dd2-8e5b2b66bf1d`, f Leyla `fa7bfcdc-603c-4bf1-a600-a371400d2f8c`.
- Corrected lines, 15: 36, 49, 56, 62, 68, 71, 98, 101, 108, 114, 125, 131, 133, 138, 141.
- Expected whole lines, 13: 8, 27, 49, 56, 68, 98, 101, 108, 130, 131, 133, 138, 141. Not corrected lines: 8, 27, 130.
- No `$G`. First cast save (step A) with 15 new line labels: Passenger, Narrator become 'Scene N <name>'.
- English, 29 Dec reading: 88 of 142 whole-line clips exist in the approved voice, 54 to record (3103 characters): 4, 6, 7, 8, 14, 23, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 49, 58, 76, 84, 85, 86, 99, 100, 106, 107, 109, 110, 111, 113, 114, 116, 118, 120, 121, 123, 125, 127, 128, 130, 131, 135, 136. Sentence clips on lines not going whole: 209 wanted, 70 do not exist (60 of them on lines whose whole clip is also missing).
- Row ids, texts, labels: `five/tur.json`. English clip per line: `five/tur-english.json`.

### Danish (`dan_for_eng`)
- Lines 142: Søren (m) 66, Mette (f) 76. English the same split: Tom-006 66, Charlotte 76.
- Voices: m Søren `a466f9e2-28eb-4bb7-925c-8e8984950700`, f Mette `eb929394-68e7-4e08-bd2f-e7055728a5e1`.
- Corrected lines, 20: 7, 8, 24, 28, 31, 32, 33, 36, 43, 46, 57, 60, 61, 62, 66, 67, 95, 96, 135, 141.
- Expected whole lines, 14: 7, 8, 24, 28, 31, 32, 43, 57, 60, 66, 67, 95, 135, 141. All are corrected lines.
- No `$G`. First cast save (step A) with 15 new line labels: Passenger, Narrator become 'Scene N <name>'.
- English, 29 Dec reading: 77 of 142 whole-line clips exist in the approved voice, 65 to record (3560 characters): 8, 13, 23, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 44, 45, 46, 47, 48, 50, 57, 58, 59, 60, 61, 62, 67, 68, 70, 72, 74, 76, 84, 85, 86, 88, 89, 90, 98, 99, 100, 105, 107, 109, 111, 113, 114, 116, 118, 120, 121, 123, 125, 127, 128, 130, 131, 132, 135, 136. Sentence clips on lines not going whole: 207 wanted, 81 do not exist (71 of them on lines whose whole clip is also missing).
- Row ids, texts, labels: `five/dan.json`. English clip per line: `five/dan-english.json`.

### Polish (`pol_for_eng`)
- Lines 142: Marcin (m) 67, Ewa (f) 75. English the same split: Tom-006 67, Charlotte 75.
- Voices: m Marcin `d358377a-cd1d-45c5-abd0-701314e36cbe`, f Ewa `f8aacd6e-1ac2-42d3-bcbf-125336ecd0f2`.
- Corrected lines, 33: 2, 3, 7, 28, 31, 34, 41, 47, 49, 53, 56, 61, 69, 73, 77, 79, 83, 85, 95, 106, 107, 108, 111, 114, 116, 121, 131, 133, 135, 136, 138, 139, 141.
- Expected whole lines, 24: 2, 3, 7, 28, 31, 41, 56, 69, 73, 77, 79, 83, 85, 95, 108, 111, 121, 131, 133, 135, 136, 138, 139, 141. All are corrected lines.
- No `$G`. First cast save (step A) with 15 new line labels: Passenger, Narrator become 'Scene N <name>'.
- English, 29 Dec reading: 82 of 142 whole-line clips exist in the approved voice, 60 to record (3353 characters): 3, 4, 12, 23, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 49, 50, 52, 53, 55, 56, 57, 58, 59, 71, 76, 84, 85, 86, 89, 90, 99, 100, 103, 105, 106, 109, 111, 114, 120, 121, 123, 125, 127, 128, 130, 131, 132, 135, 136. Sentence clips on lines not going whole: 187 wanted, 66 do not exist (59 of them on lines whose whole clip is also missing).
- Row ids, texts, labels: `five/pol.json`. English clip per line: `five/pol-english.json`.

### Thai (`tha_for_eng`)
- Lines 142: Chakrit (m) 73, Narin (f) 69. English the same split: Tom-006 73, Charlotte 69.
- Voices: m Chakrit `aaa0bf6d-bc07-40f2-bc6b-66afc5fd42f6`, f Narin `273193f7-dbff-438e-b8af-fcc499200b1c`.
- Corrected lines, 47: 1, 3, 7, 9, 10, 12, 13, 14, 29, 31, 33, 34, 36, 38, 46, 49, 52, 56, 57, 61, 62, 67, 68, 73, 77, 79, 81, 83, 85, 103, 110, 112, 115, 117, 119, 121, 123, 125, 128, 130, 131, 132, 133, 135, 137, 139, 141.
- Expected whole lines AT THE PLAN, 36, with joins.json in place: 3, 7, 9, 12, 13, 14, 27, 28, 31, 38, 43, 54, 56, 57, 67, 68, 73, 77, 79, 83, 84, 85, 86, 99, 117, 119, 121, 130, 131, 132, 133, 135, 137, 139, 141, 142. (The earlier "13" was wrong: a corrected line has no clips on the copy, so the plan makes it whole and the splice puts the pieces back, as in Dutch.) Not corrected lines: 27, 28, 43, 54, 84, 86, 99, 142.
- Splice list, 26: 3, 7, 9, 13, 14, 38, 56, 57, 67, 68, 73, 77, 79, 83, 85, 117, 119, 121, 130, 131, 132, 133, 135, 137, 139, 141. Still whole at the end, 10: 12, 27, 28, 31, 43, 54, 84, 86, 99, 142; these go to Tom and Kai by number. Line 13's first piece reuses line 1's greeting clip (same words, line 1 ends in "!"): someone listens to it, and it goes in the shared pieces list (7c, step 6).
- No `$G`. First cast save (step A) with 10 new line labels: Narrator become 'Scene N <name>'.
- English, 29 Dec reading: 98 of 142 whole-line clips exist in the approved voice, 44 to record (2468 characters): 4, 5, 13, 23, 28, 37, 39, 42, 43, 44, 45, 46, 47, 49, 59, 60, 61, 62, 64, 66, 69, 72, 73, 76, 78, 80, 82, 84, 85, 86, 87, 101, 103, 105, 107, 109, 121, 123, 125, 127, 128, 130, 131, 136. Sentence clips on lines not going whole: 199 wanted, 58 do not exist, on 33 lines (#816's count, made with the earlier list of 13 whole lines; recount before use).
- Row ids, texts, labels: `five/tha.json`. English clip per line: `five/tha-english.json`.

English follows the approved cast of each course (page e888e6fc, approved by Kai's side 29 Dec 21:15Z): same man or woman in both languages on every line. The English column in `all/CAST-PER-LINE.md` is older and must NOT be used.

## Before recording (each course; the separate job)
R1. Held copy exists, corrected texts saved, live `pod-1` unchanged. Swedish and Turkish: done 31 Dec.
R2. Word maps (Dutch step 1b) are null on every corrected line. The text save clears them, so this only confirms it. A map still there = STOP.
R3. Step A, for the four courses only:
   - Body, op `pod.cast.set`, with `pod_slug` `pod-1-new-voices` and `expect_current` holding the stamps `speakers`, `lines` and `pod_cast` (refused without them; take the `pod_cast` stamp from the first dry run, as in Dutch step 7): every label the lines carry after the change, gender and target voice as approved, provider `cartesia`, voice id with `cartesia_` in front; the `relabels` from `five/<course>.json`; the KNOWN side copied unchanged from the saved cast. No unused name, no missing gender. Never from pod-cast-planner, never serving_ok, and pod_cast only as a stamp in `expect_current`, never in the change.
   - Dry run, read, apply on #528's word, keep the undo, read back. Refused for any reason = STOP.
   - Some line labels carry brackets, e.g. 'Neighbour (8 am)': Turkish four, Danish and Polish lines 1, 7, 10, 13, Swedish lines 1, 10, 20, 23. The cast names are written WITHOUT the brackets. The count in R5 proves they resolve.
R4. Recording files (rows-before, speakers-before, picks) are made AFTER step A, so they carry the new labels. Swedish: made already, with gender f on Interlocutor and Staff.
R5. COUNT PER VOICE, every line, against the course's numbers above and its approved line list. This comes before any recording, because a sex wrong at both render and plan gives NO warning. Also: every text equals the held copy; corrected texts are in; characters under the night's stop. Swedish: 11 Interlocutor and Staff lines Freja, 21:13 Freja, 21:14 Nils. Thai: Sarah's seven lines are Narin, exactly 7.
R6. Dry run of the recording shows the same voices. Then record, only on #528's word for that night.
R7. Missing English whole lines are recorded through the one audio route, in their own slot. Shared lines once only.

## After recording and listening
Both listeners' marks read, then:
- **Step 1 (trial plan):** same, with the course's counts. Swedish with `$G` full count, without it 11 lines short. The other four: no `$G`, full count, no WARNING.
- **Step 1b:** confirm only.
- **Step 2:** the snapshot's cast must equal the cast after step A (Swedish: the saved cast). Whole-line test must give EXACTLY the course's list above. Any other list = STOP.
- **Step 3:** the pause list, whole-line numbers by reason and clip ids go to #528 AND Kai's Watson before any plan. Over about 40 whole = say that first.
- **Lines losing their pieces, every language:** at the plan add `--clips-today=<the live pod-1's rows-before.json>`. Read `switch-went-whole.json` before the switch: it names each line with several clips today that would play whole, and why. Every line on it must be on the course's splice list or already agreed as whole; any other = STOP. The WARNING about a missing --clips-today = STOP. Never plan Thai without joins.json.
- **Steps 4, 5, 6:** same. All lines planned, none left. Swedish passes `$G` at plan; the others do not. Second job repeats the count before the switch.
- **Step 7 (cast save):** own body per course, written after the real plan. `expect_current.speakers` = the stamp of that plan's speakers.after. English voices: Tom-006 for a man, Charlotte for a woman. Swedish names Interlocutor and Staff as Freja / Charlotte, which covers every scene. The first dry run may name pod_cast only. For the four, `expect_current.lines` is the stamp taken AFTER step A, the body uses the new 'Scene N' names, and it must NOT repeat the relabels.
- **Step 7b:** below.
- **Step 8 (splice):** dry run the course's whole lines, two first, then the rest on #528's word.
- **Step 9 (voice check):** own approved-cast.json per course, both languages. A line that goes whole needs `"sentences": 1` there, only after Tom and Kai agree to it. Again just before learners get the pod.
- Polish and Thai staging pages say both readers were AI and no native speaker has read the lines.

## 7b. English clips (writes on the held copy; #528's word)
Route: `POST /api/production/<course>/link-clip`. **It WRITES unless the body says `"dryRun":true`.** At most 500 links a call. It does not check the voice, so we must.
1. After step 7, not earlier, and before the first link: read the held copy (`GET '/api/pod-scripts/<course>?slug=pod-1-new-voices'`) and save, for every line, the present English clip ids. This file is the only undo. No file = no apply.
2. A separate job checks that every new clip is in the voice of its line and says exactly its words. The ids in `five/<course>-english.json` are from 29 Dec and matched without punctuation, so each is checked again.
3. Whole line: `{"podSentenceId":"<row>","role":"known","audioId":"<new>","replace":true,"expectCurrent":"<present>"}`. Sentence clip: the same with `"role":"knownsegment"`; it only replaces a clip already there and fails on a line with no sentence clips. Lines that go whole get only the whole-line link.
4. Dry run all, with `"dryRun":true`. Any refusal = STOP and send it to #528. By the code a clip filed under another course is accepted; the dry run shows it. A call is NOT all-or-nothing: if one link is refused the good ones are still written, so after any refusal on apply read everything back before anything else.
5. Apply two lines, read both back in both languages, then the rest on #528's word. Read all back: every English clip in the approved voice, no target clip changed.

## 7c. English pieces from the new recording (writes on the held copy; #528's word)
Only after the splice AND 7b: each line's whole English clip must already be the approved one.
1. Dry run: `POST /api/admin/pods/<course>/splice` with `{"pod":"pod-1-new-voices","orders":"<every line in pieces>","recutEnglish":true}`, at most 200 lines a call. Each line is listed with its reason: already right, would recut, refused, or plays whole. It also says which pieces are cut and which are shared: the database keeps one clip per sentence and voice, so two lines that both say "Yes." use the same one, which may come from another line's recording. A shared piece is named by its clip id, or by the line that will make it. The line is refused if the shared clip has an open flag, or if a clip differs from it only in punctuation or case. On the 29 Dec saved files that is one line: 121 "Hello." against line 11 "Hello!", in Turkish, Danish and Thai. Pieces a line already has ("already right") are not checked for flags or punctuation.
2. Any refused line = send the list to #528. A refused line is left exactly as it was.
3. Apply two Turkish lines with `"apply":true`, at least one with a shared piece in the dry run, and read both back in both languages. Someone listens to both, above all to how the shared piece sits beside the cuts. The rest on #528's word. For the first course someone listens to all its English pieces: English is cut at the longest pauses, not at word times.
4. Run it again without apply: every line must say already right, and nothing is written.
5. Undo file: `splice.rollback-<time>.json` in the run's folder, put back through `POST /api/admin/pods/<course>/undo-clips`. It is newer than the splice's own undo files, so it goes first.
6. **Shared pieces list, to #528 after EACH run on the held copy, before any learner gets the lines.** For each: line, clip id, words as filed. It includes every reused piece in the Thai run, line 13 among them, and every piece of the lines the English tool calls already right: the code checks neither for flags or punctuation.
   - Open flags: `GET /api/production/<course>/audio-flags` lists one course's flags with clip ids; match them by id. A shared clip can belong to another course, so read that course too.
   - The clip marks route shows all of it, at most 200 clip ids a call: `GET /api/admin/clip-marks?ids=<id>,<id>` (through call.cjs, like the other pod calls). For each clip: open flags from any course (`audio_flags` and `audio_clip_flags`), whether it is wanted for recording again (`course_audio.rerecord_wanted`), and what it really says where that differs from its filed words. It is commit `d2865cfb162480bb3801ac427baa99e8cc62334c`, NOT live yet: it lands Friday 8 January about 10:00Z on #528's word, if reviewed SAFE by Thursday 12:00Z. A second commit, `66fc628d575aea4f49ae5525f6ec53321c15eb3d`, adds `lapsedFlags`: flags raised on an older version of the clip, with both version numbers; same push if SAFE by Friday 08:00Z, otherwise later. No line with a shared piece goes to learners before BOTH commits are in and its list has been run again through the route. A piece wanted for recording again goes to #528 before its line goes to learners; different spoken words are for a person to judge, never refused automatically. If the route answers with an error, or names an id as not found, the list is not finished.
   - #528 dropped "approved" as a condition: the database has no such mark.
7. **"Hello." and "Hello!" (lines 11 and 121; Turkish, Danish, Thai).** #528's ruling: leave line 121 refused, no code change, and bring it to #528 with the Turkish dry run. A question never shares a clip with a non-question.

## Undo: last write first
English pieces from 7c, splice (newest first), English links (the same calls with the two ids swapped), cast save, switch, then step A for the four courses.
