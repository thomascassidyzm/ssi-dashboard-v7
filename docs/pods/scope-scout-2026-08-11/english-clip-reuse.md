# English clip reuse for the new 231-line pod-0 — survey (2026-08-11)

**Read-only survey. No writes, no audio, nothing triggered.** The four scripts that produced every number
are committed *in this directory* (`eng-reuse.cjs`, `eng-reuse-final.cjs`, `eng-percourse2.cjs`,
`eng-variant-rescue.cjs` — they run from `scripts/pod-survey/`, which is gitignored), together with their
JSON outputs (`eng-lines-final.json`, `eng-percourse2.json`, `eng-variant-rescue.json`). Those are the
evidence for every table below.

---

## Headline

**79 English clips need generating** to cover the whole 231-line pod-0 canon estate-wide, *if* the English
side is standardised on the two xAI clone voices already in use (Olivia `xai_bedd6226` female / Tom
`xai_gfzdpspr5fdp` male). That is 79 renders, once, for all 59 courses.

Plus **295 per-language clips** for the 5 `[target language]` placeholder lines — 5 lines × 59 courses.
Those are genuinely per-language and cannot be shared.

If the estate instead keeps each course's *current* cast, the number is **77–226 clips per course** (see
the per-course table) — 5,837 renders instead of 79. The whole reuse question turns on the
casting decision, not on the audio pipeline.

---

## 1. How an English pod clip is actually keyed — and whether it is shareable

### What the schema says

`course_audio` columns that identify a clip: `course_code`, `text`, `text_normalized`, `language`, `role`,
`voice_id`, `origin`, `s3_key`. The live unique constraint the writers conflict on is

```
UNIQUE (course_code, text_normalized, language, role, voice_id)
```

(`services/phases/phase8-audio-v13.cjs:5934` upsert `onConflict`, and the same five columns in
`services/voice-engine/pods-registration.cjs:279`.)

### What the design says

`services/shared/clone-copy-match.cjs` states Tom's ruling verbatim: the identity key is
**`(language, exact normalized text, voice_id)`** — *"Role and course-direction are NOT part of the key —
an English clip rendered as known-side audio in a X_for_eng course is byte-identical content to the same
clip needed as target-side audio in eng_for_X, so it satisfies either slot."* `computeAudioKey()` builds
exactly that three-part key and `decideCopy()` matches against candidate rows from **any course, any role**.

### Verdict — shareable in principle, per-course in practice

**An English clip IS shareable across courses.** Same text + same voice = byte-identical audio; the design
says so and the clone-copy pass implements it by copying the row (pointing at the *same* `s3_key`) into the
destination course rather than re-rendering.

**But the pod generator does not use it.** `generatePodAudio()` (phase8:5851) calls
`findExistingAudio(courseCode, …)` (phase8:5799) which filters `.eq('course_code', courseCode)`. A pod clip
that exists in another course is invisible to it, so it renders again.

Proved from live rows, not docs. Across the 8,415 English `course_audio` rows whose text matches a
canonical pod-0 line:

| measure | value |
|---|---|
| distinct `(text, canonical voice)` identities | 805 |
| distinct S3 objects storing them | 8,292 |
| **duplication factor** | **10.3 objects per identity** |
| identity groups spanning >1 course | 600 |
| …of which share one `s3_key` | **7** |
| …of which have a separate object per course | **593** |

Worst cases: `"and then"` in `xai_gfzdpspr5fdp` — 76 rows, 52 courses, **70 separate S3 objects** of the
same two words in the same voice. `"excuse me, is this seat taken"` in `xai_bedd6226` — 36 courses, 36
separate objects.

So the estate has already paid ~10× for its existing pod-0 English audio. The 79-clip headline assumes we
stop doing that: render once, copy the row per course (which is what `clone-copy-pass.cjs` already does for
the non-pod path).

**Language spelling caveat, already known:** the matching English rows spell `language` four ways —
`eng` (7,292), `en` (1,120), `en-GB` (3) — and voices two or three ways (`gfzdpspr5fdp` 1,836 vs
`xai_gfzdpspr5fdp` 271; `leo` 1,366 vs `xai_leo` 163). Every number in this survey canonicalises both
through `services/shared/clip-identity.cjs`. A reuse pass that does not will miss most of its own inventory.

---

## 2. The 231 lines: carried over vs genuinely new

Old canon taken from `docs/pods/pod0-live-snapshot-2026-08-06.json` (142 rows, the pre-2026-08-06 live
state). Text matched on `normalizeForDb()` after straightening curly apostrophes — the same normalisation
the audio column uses.

| bucket | lines |
|---|---|
| canonical pod-0 rows | 231 |
| `[target language]` placeholder lines | 5 |
| **non-placeholder lines** | **226** |
| (a) carried over from the old 142 | 135 |
| (b) genuinely new | 91 |

*Reconciliation:* the update report says all 142 old rows matched the new canon exactly once. 135 + 5
placeholders = 140. The remaining **2 old lines were reworded — em-dash → hyphen only**:

- s9 `"Excuse me — do you have anything gluten-free? Or for vegetarians?"` → `" - "`
- s12 `"Good morning. I'm not feeling great — could you recommend something?"` → `" - "`

Their audio exists under the em-dash spelling **including in both clone voices** (verified). They count as
"new" to an exact-text matcher and as "carried" to a human ear. `eng-variant-rescue.cjs` recovers both; the
79-clip headline includes that rescue. This is the whole punctuation-drift class — a targeted variant probe
over all 82 gap lines found **exactly these 2** and nothing else, so the class is closed, not open.

### Existing-clip coverage, (a) vs (b)

Coverage = an English `course_audio` row exists **anywhere in the estate** with that exact normalised text,
in any voice.

| bucket | lines | have a clip somewhere | no clip anywhere |
|---|---|---|---|
| (a) carried over | 135 | **135 (100%)** | 0 |
| (b) genuinely new | 91 | **21 (23%)** | 70 |
| all non-placeholder | 226 | 156 (69%) | **70** |

The 21 covered "new" lines are mostly short drill fragments that already exist elsewhere in the estate
(scenes 15–21 are drill chunks; e.g. number/colour tails). Per scene:

| scene | lines | new | new lines with a clip |
|---|---|---|---|
| 1, 4–14, 22 (unchanged scenes) | 136 | 2 | 0 (both are the em-dash pair) |
| 2 (grew 2→5) | 5 | 3 | 2 |
| 3 (grew 3→10) | 10 | 7 | 7 |
| 15–21 (new "Extra phrases") | 80 | 79 | 12 |

Scene 3's growth is essentially free. Scenes 15–21 are where the work is: 80 lines, 68 with no clip at all.

### Coverage by voice (of the 226)

| voice | covers | carried | new |
|---|---|---|---|
| `xai_gfzdpspr5fdp` (Tom, m) | 137 | 128 | 9 |
| `xai_bedd6226` (Olivia, f) | 94 | 80 | 14 |
| `azure_en-GB-SoniaNeural` | 92 | 82 | 10 |
| `azure_en-GB-RyanNeural` | 69 | 65 | 4 |
| `xai_leo` | 61 | 61 | 0 |
| `azure_en-GB-ThomasNeural` | 32 | 31 | 1 |
| `azure_en-GB-LibbyNeural` | 30 | 29 | 1 |
| `azure_en-GB-AlfieNeural` | 30 | 30 | 0 |
| `azure_en-GB-HollieNeural` | 16 | 16 | 0 |

No single voice covers more than 137 of 226. The two clone voices together cover 145 (82 lines exist in
*both*).

---

## 3. The generation-needed number, three ways

Speaker genders come from the live `listening_pods.speakers` maps. 87 of the 226 lines are voiced by a
gendered character (36 f / 51 m); **139 are voiced by gender-neutral speakers** — chiefly `Learner` (78
lines, all in the new scenes 15–21), plus `Narrator` (16) and `Customer 1/2/3` (27). For those the casting
is a free choice, which is why the number moves:

| casting policy for the 139 neutral lines | clips to generate | of which carried-over | of which new |
|---|---|---|---|
| either clone voice accepted (reuse-maximising) | **79** | 7 | 72 |
| all neutral lines → Tom (m) | 80 | 8 | 72 |
| all neutral lines → Olivia (f) | 94 | 19 | 75 |

All three include the 2 em-dash rescues. **79 is the headline.**

The reuse-maximising policy costs nothing pedagogically: Aran's ruling (recorded in the canonical doc) is
that scenes 15–21 are chunks with no forced to-and-fro, so which of the two voices reads a given `Learner`
line is a free choice — take whichever one already has the clip.

### Placeholders — NOT shareable

5 lines contain `[target language]` and are substituted per language, so each is a distinct clip per course:

| # | scene | line |
|---|---|---|
| 33 | 6 | "I'm sorry, I didn't understand you. I'm learning [target language]. Could you say that again more slowly?" |
| 94 | 10 | "You're welcome. Are you here on holiday? You speak very good [target language]." |
| 95 | 10 | "That's very kind of you! Yes, I'm on holiday, and I need to practice more to speak [target language] better. Thank you very much, and goodbye." |
| 221 | 22 | "Would you mind if I tried to practise speaking [target language] with you? I haven't been learning for very long, and I still feel a little nervous about speaking with other people." |
| 226 | 22 | "I think you're doing very well. I'm impressed. I think you're ready to start speaking [target language] to anyone who speaks [target language]." |

None of the 5 has a clip under the raw placeholder text (correctly — the placeholder is never spoken).
**5 × 59 courses = 295 clips**, and they are irreducible: 5 per course, forever, per canon revision.

---

## 4. Per-course table

70 pod-0 pods exist across 68 course/slug pairs. For each, every one of the 226 non-placeholder lines is
scored against **that pod's own cast voice for that line's speaker**:

- **A** — already linked in this pod, in the right voice
- **B** — a clip exists in this course, right voice, not linked to the pod
- **C** — a clip exists in another course, right voice (a row-copy away, no render)
- **D** — no clip in that voice anywhere: generation needed

| course | slug | sents now | A linked | B in-course | C elsewhere | **D generate** |
|---|---|---|---|---|---|---|
| zho_for_eng | pod-0 | 142 | 117 | 5 | 27 | 77 |
| kor_for_eng | pod-0 | 142 | 120 | 1 | 28 | 77 |
| nep_for_eng | pod-0 | 142 | 118 | 5 | 26 | 77 |
| jpn_for_eng | pod-0 | 142 | 117 | 1 | 31 | 77 |
| ron_for_eng | pod-0 | 142 | 111 | 6 | 32 | 77 |
| ara_eg_for_eng | pod-0 | 142 | 109 | 7 | 33 | 77 |
| ita_for_eng | pod-0 | 142 | 108 | 4 | 37 | 77 |
| ukr_for_eng | pod-0 | 142 | 106 | 3 | 40 | 77 |
| por_for_eng | pod-0 | 142 | 106 | 3 | 40 | 77 |
| fra_ca_for_eng | pod-0 | 142 | 105 | 10 | 34 | 77 |
| nor_for_eng | pod-0 | 142 | 105 | 8 | 36 | 77 |
| por_br_for_eng | pod-0 | 142 | 102 | 3 | 44 | 77 |
| ara_for_eng | pod-0 | 142 | 102 | 2 | 45 | 77 |
| ell_for_eng | pod-0 | 142 | 102 | 7 | 40 | 77 |
| spa_mx_for_eng | pod-0 | 142 | 101 | 6 | 42 | 77 |
| est_for_eng | pod-0 | 142 | 101 | 9 | 39 | 77 |
| swa_for_eng | pod-0 | 142 | 101 | 10 | 38 | 77 |
| nld_for_eng | pod-0 | 142 | 99 | 4 | 46 | 77 |
| bul_for_eng | pod-0 | 142 | 97 | 13 | 39 | 77 |
| fas_for_eng | pod-0 | 142 | 97 | 6 | 46 | 77 |
| eus_for_eng | pod-0 | 142 | 96 | 13 | 40 | 77 |
| tur_for_eng | pod-0 | 142 | 96 | 4 | 49 | 77 |
| swe_for_eng | pod-0 | 142 | 95 | 11 | 43 | 77 |
| gle_for_eng | pod-0 | 142 | 94 | 9 | 46 | 77 |
| pol_for_eng | pod-0 | 142 | 90 | 7 | 52 | 77 |
| dan_for_eng | pod-0 | 142 | 88 | 11 | 50 | 77 |
| hye_for_eng | pod-0 | 142 | 82 | 14 | 53 | 77 |
| isl_for_eng | pod-0 | 142 | 79 | 7 | 63 | 77 |
| spa_for_eng | pod-0 | 142 | 78 | 1 | 70 | 77 |
| **deu_for_eng** | pod-0 | 142 | **0** | 1 | 148 | 77 |
| **fra_for_eng** | pod-0 | 142 | **0** | 1 | 148 | 77 |
| lav_for_eng | pod-0 | 142 | 103 | 8 | 33 | 82 |
| lit_for_eng | pod-0 | 142 | 98 | 7 | 39 | 82 |
| hin_for_eng | pod-0 | 142 | 80 | 4 | 59 | 83 |
| eng_for_por / deu / ita / fra / spa | pod-0 | 142 | 6 | 6 | 128 | 86 |
| eng_for_ara / jpn / zho / kor | pod-0 | 142 | 6 | 11–14 | 120–123 | 86 |
| eng_for_tam / urd / pan / guj / sin / hin / ben | pod-0 | 142 | 6 | 2–3 | 131–132 | 86 |
| deu_at_for_eng | pod-0 | 232 | 37 | 1 | 102 | 86 |
| hrv_for_eng | pod-0 | 142 | 98 | 14 | 25 | 89 |
| cat_for_eng | pod-0 | 142 | 89 | 4 | 40 | 93 |
| ara_sy_for_eng | pod-0 | 142 | 95 | 2 | 27 | 102 |
| spa_for_eng | pod-0-unrecorded | 232 | 1 | 20 | 103 | 102 |
| heb_for_eng | pod-0 | 142 | 77 | 6 | 37 | 106 |
| tha_for_eng | pod-0 | 142 | 71 | 7 | 29 | 119 |
| cat_for_spa, eus_for_spa | pod-0 | 142 | — | — | — | *no English side* |
| spa/ita/zho/deu/fra_for_jpn | pod-0 | 142 | — | — | — | *no English side* |
| cym_n_for_eng | pod-0-unrecorded | 232 | 0 | 0 | 0 | 226 |
| cym_s_for_eng | pod-0-unrecorded | 232 | 0 | 0 | 0 | 226 |
| cym_n_for_eng / cym_s_for_eng | pod-0 | 0 | 0 | 0 | 0 | 226 |
| fin_for_eng | pod-0 | 142 | 0 | 0 | 0 | 226 |
| zzz_test_for_eng | pod-0 | 6 | 0 | 0 | 0 | 226 |

Full machine-readable table: `scripts/pod-survey/eng-percourse2.json`.

**How to read the C column.** C is the prize. Summed across courses it is 4,044 clip-slots that are a
row-copy away — same voice, same text, already rendered and paid for in some other course, invisible to
`findExistingAudio` today because it filters on `course_code`.

**Why every X_for_eng row shows D = 77.** They share one cast shape (Sonia/Leo/Olivia/Hollie/Ryan/Libby/Tom),
so they all hit the same 77 uncovered `(line, voice)` combinations. The variation is entirely in A/B/C —
i.e. in *where* the existing clips are, not in how many are missing.

**The Welsh and Finnish rows (226) are honest, not broken.** `fin_for_eng` has 142 sentences but zero English
clips of any kind; the Welsh pods are the human-recording pods whose cast is `human_*` voices, and no human
English take exists for any canonical line. Under a shared-clone-voice standard they inherit the same 79
clips as everyone else; under their own human cast they need 226 recordings each.

---

## 5. Explicit gaps and things worth Tom's eye

1. **`deu_for_eng` and `fra_for_eng` pod-0 English audio is entirely mis-cast.** Every linked English clip
   in both pods is voiced by `eve` — one female voice reading Bartender, Waiter, James, Narrator, everyone —
   while their `speakers` maps say Sonia/Leo/Olivia/Hollie. 210 linked clips (142 + 68) whose voice contradicts their
   own cast. Not my brief, and I changed nothing; flagged because it is exactly the failure shape
   `docs/voice-engine/welsh-pods/cast-two-voice-2026-08-11.md` fixes.
2. **66 of 70 pod-0 pods are still on the old 142-line text.** Only `cym_n_for_eng:pod-0-unrecorded`,
   `cym_s_for_eng:pod-0-unrecorded`, `spa_for_eng:pod-0-unrecorded` and `deu_at_for_eng:pod-0` carry 232
   rows. Nothing in this survey depends on the pods being updated — coverage was computed against the
   canonical text, not against pod rows — but no reuse can be *linked* until the text propagates.
3. **The two em-dash lines are a canon-text question, not an audio question.** Cheapest fix is to restore the
   em-dash in `canonical_pod_scenarios` for global_order 73 and 110 so the existing clips match exactly.
   Otherwise the matcher needs dash-variant tolerance, or we pay for 2 pointless renders. Not actioned.
4. **Multi-sentence pause cues.** `generatePodAudio` rewrites multi-sentence turns as `"A … B"` before
   synthesis and stores *that* as the clip text, so a canonical line that a pod stores as one multi-sentence
   turn is keyed differently from the same line rendered as a single sentence. All matching here was done
   against the canonical line text; if a future pass renders turns rather than sentences, its keys will not
   be these keys. **Not quantified — explicit gap.**
5. **`role` is in the DB unique key but not in Tom's identity ruling.** A cross-course copy therefore has to
   choose a role for its new row (`known` vs `target1`) even though the audio is identical. The clone-copy
   path already handles this; noting it because it is the one place where the DB constraint and the design
   disagree.
6. **`text_normalized` holds two conventions** (trailing `?` kept pre-March-2026, stripped since). Every
   lookup here used `audioKeyCandidates()` and matched on both. A reuse pass using `.eq()` will silently
   miss the older rows.
7. **`.env.psql` exists but `psql` is not installed on this machine**, so everything was done through
   supabase-js. `ilike` full-text probes over `course_audio` time out server-side; the punctuation-variant
   probe was rewritten to use indexed `text_normalized` lookups instead. Any wider fuzzy sweep will need
   real SQL access.

---

## 6. What this says to do next (not actioned)

Standardise the pod English side on the two clone voices, then:

1. Render **79** English clips once, into one course.
2. Copy the rows (same `s3_key`) into all 59 courses — `tools/course-optimization/clone-copy-pass.cjs`
   already implements exactly this and already canonicalises language/voice via `clip-identity.cjs`.
3. Teach the pod path to see them: `findExistingAudio` (phase8:5799) is the one line — it filters
   `.eq('course_code', courseCode)` where the ruling says course is not part of the identity.
4. Render the **295** placeholder clips per language (5 × 59). These are the irreducible floor.

Total new renders: **374**. Against the 5,837 the current per-course path would produce for the same
coverage (sum of column D across the 59 courses).
