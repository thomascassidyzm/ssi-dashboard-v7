# spa_for_jpn: the seed-1 quiero LEGO and the 28 silent slots — plan (cs #298, 3 Dec 2026)

Read-only. Nothing has been written to the course and nothing has been recorded. Read from the nightly QA copy `ssi_copy_20261203t033000z` with the committed tool `tools/course-optimization/course-dump-readonly-2026-10-14.cjs`; library and cost answers are free dry runs of Popty's render route (0 characters spent).

## In plain words

- **The quiero LEGO is not missing.** spa_for_jpn has had `S0001L01 〜したい = quiero` since 16 March, with all three clips and its intro ("〜したい をスペイン語で言うと："). The learner hears it in round 1, before any row uses quiero. What it lacks is **practice rows**: it has none, so the night scan (which reads rows) never saw it. **The 65 rows in seeds 1-8 are fine and need no change.** No LEGO fix is proposed.
- **The 28 silent slots are real.** 24 practice rows and 4 LEGO debuts are missing at least one clip, and 4 LEGOs (S0065L02, S0147L02, S0267L02, S0274L01) are completely silent, so the app skips their debut.
- **The fix:** link 9 clips that already exist (0 characters), record 43 clips (**825 characters**), correct 6 Japanese prompts that are wrong before they get recorded, and delete 1 row. Hold 2 LEGOs (S0065L02, S0291L01).

## 1. What happened to the LEGO (evidence)

- `course_legos` row S0001L01: known `〜したい`, target `quiero`, `is_new` true, created 2026-03-16 14:42Z, updated 2026-05-12 (the course-wide update, same timestamp as L02-L05). `last_edit_event_id`, `hand_edited_by` and `intro_hand_by` are all empty, so no Popty edit has ever touched it. It was never deleted and it was not left out when the course was built.
- Clips: known 7c46577b, target1 f84d982a, target2 de850fcc, intro 8447cb47 (azure Shiori).
- How the app plays it: the learning app (`packages/player-vue/src/providers/generateLearningScript.ts` on ssi-learning-app staging c6dbb0390, about lines 1712-1800) gives every new LEGO in `course_legos` its own round: an intro, then a debut. Practice rows are optional. An intro needs an intro or known clip plus target1, and a debut needs all three clips; S0001L01 has all of them. So round 1 is the quiero intro and debut, and seed 1's L02 rows (話したい = quiero hablar …) follow in rounds 2-5.
- The one real effect of having no rows: S0001L01 gets no build phrases in round 1, and no spaced-review visits of its own (the app skips a LEGO whose review pool is empty). quiero is still reviewed heavily through the 65 later rows.
- Why the scan got it wrong: it looked for a LEGO among the played rows, and a LEGO with no rows has no played rows. This is the same kind of LEGO-finding fault as cs #957 and cs #960.
- Limit: tonight's copy (3 Dec) was read, not the 2 Dec copy the scan used, because that copy has been replaced. The created and updated dates, plus the absence of any edit event, show the row was already there on 2 Dec.

## 2. Comparison: seed 1 in other courses

| Course | Seed 1 L01 | Its rows | Intro |
|---|---|---|---|
| spa_for_jpn | 〜したい = quiero | none | 〜したい をスペイン語で言うと： |
| spa_for_eng | I want = quiero | 1 build "I want = quiero", the LEGO itself, which the app treats as the debut and skips | The Spanish for: 'I want', is: |
| spa_for_zho | 想 = quiero | 1 use "我想 = quiero" (this one plays) | 西班牙语里。「想」。如「我想」。是： |
| ita_for_jpn | 話したい = voglio parlare (one combined LEGO) | components + 1 build | 話したい、…のように、をイタリア語で言うと： |
| deu_for_jpn | ドイツ語 = Deutsch (want is taught differently) | 1 build | — |

So spa_for_eng's round 1 plays exactly like spa_for_jpn's: intro plus debut only. spa_for_zho can add 我想 because 想 stands alone in Chinese. Japanese has no standalone "I want (to do)": たい only ever attaches to a verb. A row like したい would mean "quiero hacer", which breaks ZUT (one Japanese prompt, one Spanish form). **No row is proposed for S0001L01.** In passing: ita_for_jpn's seed-1 intro says 日本語を話したい ("speak Japanese") inside an Italian course. That is outside this plan.

## 3. The proposed LEGO and intro

None. S0001L01 stays exactly as it is.

## 4. The 65 rows in seeds 1-8

All of them stay unchanged. Each comes after the S0001L01 round in the order the app plays them (seed 1 L02 onwards). S0008L02 `言いたいこと = lo que quiero decir` reuses quiero inside a chunk, which is legal now that quiero has been taught.

## 5. Japanese prompts to correct before recording (text edits, all on silent slots, so no existing clip is lost)

| Id | Now | Proposed | Why |
|---|---|---|---|
| S0147L02 (LEGO) | 私を見た | 感じている私を見た | Target is `me vio sintiéndome`; 私を見た says only "saw me", so sintiéndome had no prompt (ZUT). The wording follows the course's own rows (…と感じている私を見た, S0147L02B06). |
| S0267L02 (LEGO) | 聞いた | 〜から聞いた | `saber de` means hearing from someone; the bare 聞いた would make a learner say oí. This matches the seed (友達から聞きましたか). |
| S0274L01 (LEGO) | しなければなりません | あなたは〜しなければなりません | Target is `tienes que`; with no person the prompt reads "I must" (tengo que). The course writes second-person LEGOs as あなたは… (S0040L02, S0075L01, S0267L01). |
| S0267L02B02 | お母さんから聞いた。 | あなたのお母さんから聞いた。 | Target is `he sabido de tu madre`; the Japanese did not say whose mother. |
| S0267L02B04 | 兄から聞きましたか？ | お兄さんから聞きましたか？ | 兄 is the humble word for one's own brother, but the target is `tu hermano`. |
| S0274L01U05 | 何か教えなければなりませんか？ | 私に何か教えなければなりませんか？ | Target is `decirme`, which the course teaches as 私に教える (S0070L01). |

**Delete** S0267L02B01 `聞いた = sabido de` (silent). It is the bare LEGO again with no added word, so it is not a real build.

## 6. Silent-slot table

Known clips render in the course's known cast, Cartesia `cb21b4af…` (the voice the render route named). Target clips render in the course's cast target voices; the dry run reports characters but does not name the target voice. "LINK" means an existing clip is attached through `POST /api/production/spa_for_jpn/link-clip`, at 0 characters.

| Slot | Role | Text to say | Action |
|---|---|---|---|
| S0029L03B02 | known | 話すのを楽しみにしています | LINK 014a2348-aff0-4117-ad4e-8d372376834e (azure_ja-JP-MayuNeural, from eng_for_jpn) |
| S0029L03B03 | known | 学ぶのを楽しみにしています | LINK 309097b5-d118-4284-9834-e97e82818c14 (azure_ja-JP-MayuNeural, from eng_for_jpn) |
| S0029L03B04 | known | 練習するのを楽しみにしています | LINK 10233a20-8781-4c42-8d01-894d24dd1bc5 (azure_ja-JP-ShioriNeural, from deu_for_jpn) |
| S0029L03B05 | known | もっと上手に話すのを楽しみにしています | LINK 7b1618df-b99c-4b5a-9e27-bfc27733db1b (azure_ja-JP-ShioriNeural, from ita_for_jpn) |
| S0029L03U01 | known | できるだけ早くもっと上手に話すのを楽しみにしています | RENDER 26 chars |
| S0029L03U02 | known | 今日あなたとスペイン語を話すのを楽しみにしています | RENDER 25 chars |
| S0029L03U03 | known | スペイン語をできるだけたくさん学ぶのを楽しみにしています | RENDER 28 chars |
| S0029L03U04 | known | スペイン語を話す人々と知り合うのを楽しみにしています | RENDER 26 chars |
| S0029L03U05 | known | すぐスペイン語を練習するのを楽しみにしています | RENDER 23 chars |
| S0029L03U06 | known | スペイン語をもっと上手に早く話すのを楽しみにしています | RENDER 27 chars |
| S0029L03U07 | known | できるだけ早くスペイン語を話し始めるのを楽しみにしています | RENDER 29 chars |
| S0055L02B05 | known | 昨夜はよく眠ったが遅く起きるのを楽しまない | RENDER 21 chars |
| S0135L01B07 | known | 何を思っているか理解できません | RENDER 15 chars |
| S0135L01U06 | known | これについて何を思っているかわかりません | RENDER 20 chars |
| S0147L02B01 | known | 気分がいい私を見た | RENDER 9 chars |
| S0147L02B01 | target1 | me vio sintiéndome bien | RENDER 23 chars |
| S0147L02B01 | target2 | me vio sintiéndome bien | RENDER 23 chars |
| S0147L02B02 | known | 嬉しい私を見た | RENDER 7 chars |
| S0147L02B02 | target1 | me vio sintiéndome feliz | RENDER 24 chars |
| S0147L02B02 | target2 | me vio sintiéndome feliz | RENDER 24 chars |
| S0147L02B03 | known | 準備ができている私を見た | RENDER 12 chars |
| S0147L02B03 | target1 | me vio sintiéndome listo | RENDER 24 chars |
| S0147L02B03 | target2 | me vio sintiéndome listo | RENDER 24 chars |
| S0267L02B02 | known | あなたのお母さんから聞いた。  (was: お母さんから聞いた。) | RENDER 14 chars |
| S0267L02B02 | target1 | he sabido de tu madre | RENDER 21 chars |
| S0267L02B02 | target2 | he sabido de tu madre | RENDER 21 chars |
| S0267L02B04 | known | お兄さんから聞きましたか？  (was: 兄から聞きましたか？) | RENDER 13 chars |
| S0267L02B04 | target1 | ¿has sabido de tu hermano? | RENDER 26 chars |
| S0267L02B04 | target2 | ¿has sabido de tu hermano? | RENDER 26 chars |
| S0267L02U02 | known | あの女性から聞きましたか？ | RENDER 13 chars |
| S0274L01U03 | known | 友達と話さなければなりませんか？ | RENDER 16 chars |
| S0274L01U03 | target1 | ¿Tienes que hablar con tu amigo? | RENDER 32 chars |
| S0274L01U03 | target2 | ¿Tienes que hablar con tu amigo? | RENDER 32 chars |
| S0274L01U04 | known | 明日待たなければなりませんか？ | RENDER 15 chars |
| S0274L01U04 | target1 | ¿Tienes que esperar mañana? | RENDER 27 chars |
| S0274L01U04 | target2 | ¿Tienes que esperar mañana? | RENDER 27 chars |
| S0274L01U05 | known | 私に何か教えなければなりませんか？  (was: 何か教えなければなりませんか？) | RENDER 17 chars |
| S0274L01U05 | target1 | ¿Tienes que decirme algo? | RENDER 25 chars |
| S0274L01U05 | target2 | ¿Tienes que decirme algo? | RENDER 25 chars |
| S0040L03 | known | 瞬間・ちょっと | RENDER 7 chars |
| S0048L01 | known | 大事・気にする | LINK 7c946425-4313-4d94-90c4-c3b9210cf7b2 (library, same course) |
| S0273L01 | known | 残念ながら・あいにく | RENDER 10 chars |
| S0291L01 | known | 〜といいです | HELD (see held list) |
| S0147L02 | known | 感じている私を見た  (was: 私を見た) | RENDER 9 chars |
| S0147L02 | target1 | me vio sintiéndome | LINK 25aa5797-7cb9-49ef-acf2-27244370b931 (library, same course) |
| S0147L02 | target2 | me vio sintiéndome | LINK 18629ccf-cf18-45b6-b945-23f64fb38337 (library, same course) |
| S0267L02 | known | 〜から聞いた  (was: 聞いた) | RENDER 6 chars |
| S0267L02 | target1 | sabido de | RENDER 9 chars |
| S0267L02 | target2 | sabido de | RENDER 9 chars |
| S0274L01 | known | あなたは〜しなければなりません  (was: しなければなりません) | RENDER 15 chars |
| S0274L01 | target1 | tienes que | LINK 31f00474-f136-4c24-9af5-aab11c1e4c83 (library, same course) |
| S0274L01 | target2 | tienes que | LINK 604e8d00-4cff-4072-96c1-e70e2df5a59b (library, same course) |
Notes: the four S0029L03 known lines already exist in Japanese in other courses (azure Mayu or Shiori). The render route refuses a second recording without Kai's re-record token, so the plan links them; Kai's rule of 1 Dec allows a mixed voice in the meantime. The S0048L01 known line links to this course's own `大事・気にする` clip (S0281L01). The prompts `瞬間・ちょっと` and `残念ながら・あいにく` are recorded as written, the way this course already voices its dot-joined prompts (S0040L01, S0049L01, S0281L01).

## 7. Character estimate

| Side | Characters | Provider |
|---|---|---|
| Known (Japanese) | 403 | Cartesia (cb21b4af, the course's known cast) |
| Target (Spanish) | 422 | the course's cast target voices (not named by the dry run) |
| Intro | 0 | none proposed; LEGOs without an intro clip fall back to their known clip, as the app is built to do |
| **Total** | **825** | 9 slots linked at 0 characters |

The apply job writes the 6 text edits and the 1 delete through Popty's edit route, links the 9 clips, and **queues an audio pass** (`tools/course-optimization/queue-audio-pass.cjs`) for the 43 renders. It does not render by hand.

## 8. Held (not in the plan)

1. **S0065L02 `話し始める = ponerte a hablar`** (fully silent LEGO). `ponerte a hablar` does not appear in seed 65 (`Es importante tomar tiempo para ponerte a prueba`); the seed needs `ponerte` plus `a prueba` (S0065L03). This is a mis-built LEGO, and its 7 rows already play with 話し始める (which has no "you" for -te). Fixing it means reworking seed 65's LEGOs, which is a separate job.
2. **S0291L01 `〜といいです = espero`** (known missing, 6 characters). espero is already taught as new at S0149L02 `願う`, and seed 291's Japanese (もっと上手に話せるようになりたい) does not say espero … pronto. Recording it before that is settled could waste the clip.
3. **S0048L01 and S0281L01** are both marked new with the same `大事・気にする = importa`. The plan only links the known clip; whether S0281L01 should stop counting as new is left open.
4. Seen but outside the silent slots: S0267L02U04 `父のことを聞きましたか？ = ¿Has sabido de tu padre?` (父 is your own father; it needs お父さん, and it already has a clip, so fixing it is a re-record). Seed 267's Spanish is missing its opening ¿. 8 debut LEGOs have no intro clip and play their known clip instead.
