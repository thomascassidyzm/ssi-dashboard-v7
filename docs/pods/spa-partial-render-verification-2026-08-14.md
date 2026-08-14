# The 334 clips rendered before the hold: all alive, all Manuel and Elvira, none silent

*Live verification run 2026-08-14 against S3 and the database. Read-only — nothing was written, replaced or deleted to produce it. Raw per-clip result: `docs/pods/spa-partial-render-verification-2026-08-14.json`.*

## The headline

| check | result |
|---|---|
| clips verified | **334** |
| alive on S3, bytes matching the ledger | **334 / 334** |
| **correct voice — no silent Azure fallback** | **334 / 334, zero mismatches** |
| decodable, real audio stream, positive duration | **334 / 334** |
| ASR sample (10%, every-10th) | **33 / 33 pass, 0 fail, 0 unchecked** |
| pace suspects | 5 |

**329 pass, 5 flagged.** Nothing dead, nothing silent, nothing on the wrong voice.

## The check that mattered most

The failure this render could plausibly have produced is a **silent xAI→Azure fallback**: xAI wobbles on one clip, phase 8 quietly substitutes a default Azure voice, and the result is alive, decodable, correctly paced and *not the voice you approved by ear*. Nothing downstream would notice.

It did not happen. Every one of the 334 clips carries the voice the live cast resolves for its own speaker:

| voice | track | clips |
|---|---|---:|
| **Manuel** `yis75yfp` (xAI, es-ES) | Spanish target | 107 |
| **Elvira** `es-ES-ElviraNeural` (Azure) | Spanish target | 114 |
| Leo (xAI) | English known | 112 |
| Olivia (xAI) | English known | 1 |

Manuel and Elvira are on the pods for the first time, and they are the voices you picked. **Zero voice mismatches, zero provider substitutions.**

## The ASR sample, and what it does and does not prove

Per the standing graduated-sampling policy this is the first course of the run, so it opens at **10%** — 33 clips taken every-10th rather than at random, so the result is reproducible and no long stretch is left untouched by luck.

**33 of 33 passed. Nothing failed, nothing came back unchecked.**

What that establishes is that the *run* is healthy: the voice is speaking, the language is right, clips are not truncating wholesale. It cannot find one bad clip among healthy ones and I am not going to claim it can. On the graduated model, a clean 10% here is what banks the trust that lets later courses in this run sample cheaper — and any failure would have snapped it straight back.

## The 5 pace suspects, and why I am not calling them defects

| track | speaker | text | residual | threshold |
|---|---|---|---:|---:|
| target | Elena | *¿Cómo que se ignoraron?* | −0.151 | −0.150 |
| target | Dani | *¿Por dónde empiezas con Camarón?* | −0.218 | −0.183 |
| target | Dani | *Venga, vamos a entrar en ese lío.* | −0.202 | −0.183 |
| known | Dani | *Where do you start with Camarón?* | −0.196 | −0.177 |
| known | Dani | *OK, at this point, we have to talk about the elephant in the room.* | −0.204 | −0.177 |

Read the first row: it missed by **one thousandth**. The threshold here is each voice cohort's **own 2nd-percentile residual**, so on a perfectly clean set roughly 2% of clips flag by construction. **5 of 334 is 1.5% — below the rate the calibration itself generates.**

So this is not evidence of five rushed takes. It is the gate doing exactly what it does on a healthy cohort. They are logged as suspects for an ear, never as grounds to alter a clip, and nothing has been re-rendered on the strength of them.

Two of the five are the same line in both languages — the short, punchy *Camarón* exchange — which is what a fast-but-fine delivery looks like rather than a clipped one.

## Method, so the numbers can be argued with

Per clip, from `tools/verify-pod-render.cjs`:

- **Alive** — HEAD the object `s3_key` actually names, require 200, and require the returned byte count to agree with `course_audio.file_size_bytes`.
- **Voice** — resolve the live cast for that sentence's speaker and track, and compare. `course_audio.voice_id` is written two ways on this estate (bare `yis75yfp`, provider-qualified `xai_yis75yfp`); the prefix is parsed off and the provider checked separately, so a genuine Azure substitution still fails loudly instead of hiding behind a string difference.
- **Decodable** — fetch the bytes, `ffprobe` them, require a real audio stream and a positive duration.
- **Not truncated** — duration against a Theil–Sen fit of duration~characters built from *this run's own clips*, per voice and track, so each voice is judged against itself. Texts under 8 characters are measured but never failed.
- **ASR** — whisper decode against the expected text, 10% every-Nth. `pass === null` is counted as *unchecked* and never folded into either pass or fail.

## What this does not cover

- The remaining **932 clips** are unrendered as of this run. The Spanish target half (600) is rendering now; the English half (332) is held on a separate cast question.
- The **pre-existing** English clips on the music pod are outside this scope. One of them is a real defect worth knowing about: an Olivia clip that drops its final word — *"…and return to seventeen."* That is old audio, not this render.
