# Where 1,266 comes from, line by line

*Every number below was read off the live database on 2026-08-14, after the render was stopped. Nothing here is carried over from an earlier document. Where this disagrees with any audit doc in the repo, the database wins.*

**Render is stopped.** 334 clips were produced before the hold and are linked; the remaining 932 are untouched. Nothing further renders until you say so.

---

## The short answer

```
  821 sentences in music + travel-situations
×   2 tracks per sentence  (Spanish target + English known)
= 1,642 clip slots
−   376 slots that already had audio      ← the actual reuse credit, counted, not assumed
= 1,266 clips
```

It closes exactly. **It is not a per-voice multiplier** — see below, because that was the specific thing worth ruling out.

---

## Each line of that sum, and where it was read

### 821 sentences — the two pods only, not the course

| pod | sentences | in scope? |
|---|---:|---|
| `spa_for_eng:music` | 749 | **yes** |
| `spa_for_eng:travel-situations` | 72 | **yes** |
| `spa_for_eng:pod-0` | 142 | no — fully rendered already |
| `spa_for_eng:pod-0-unrecorded` | 231 | **no — deliberately excluded, A-105** |
| | **821 in scope** | |

Read from `listening_pod_sentences` filtered to those two `pod_id`s. The other two pods contribute nothing to 1,266.

### × 2 tracks — and why it is tracks, not voices

Every pod sentence carries **two** pieces of text and therefore needs **two** clips:

- `target_text` — the Spanish line, rendered on the target voice for that sentence's speaker
- `known_text` — the English line, rendered on the known voice for that sentence's speaker

So the multiplier is **known + target combined**, not target-only.

**It is not a per-voice count.** Each sentence has exactly one speaker, and each speaker resolves to exactly one target voice and one known voice. `music` has two speakers (Elena, Dani) and `travel-situations` has five, but that does not multiply anything — a line spoken by Elena is rendered once as Elena, not once per voice in the cast. I checked this rather than assuming it: resolving the live cast for all 1,266 slots returns **0 slots with no resolvable voice** and exactly one voice per slot.

```
821 × 2 = 1,642 clip slots
```

### − 376 that already had audio — the measured reuse credit

Counted by joining each slot's `target_audio_id` / `known_audio_id` to `course_audio.created_at` and asking which pre-date this evening's run (16:28 UTC):

| | target slots already filled | known slots already filled |
|---|---:|---:|
| `music` | 0 | **376** |
| `travel-situations` | 0 | 0 |
| **total reuse credit** | | **376** |

All of it is the English known track on the music pod — a partial render from earlier in the pod's life. Not one Spanish target clip existed on either pod before tonight.

```
1,642 − 376 = 1,266   ✔
```

### The cost figure reconciles too

The 1,266 slots total **70,375 characters**, which at the pod rate is **$1.0556** — identical to what `/plan-pods` reports, because it is the same arithmetic from the same rows.

---

## One honest correction to my own number

1,266 is the count of **slots**, and it is what you approved. The count of **distinct TTS calls** is slightly lower: among those 1,266 slots there are **1,261 distinct (voice, track, text) combinations** — 5 slots are repeats of a line already in the set and need no second call.

Practical effect: **5 clips, about $0.0004.** It does not move the decision, but 1,266 is the honest ceiling rather than the exact number of syntheses, and you asked for the real figure rather than the tidy one.

---

## Reconciling against job #518 — they count disjoint sets

#518's recount gave `spa_for_eng` **128 draft pod-canon lines / 112 pending target renders**. Both figures are live and correct right now:

| pod | draft lines | target clips missing |
|---|---:|---:|
| `pod-0-unrecorded` | **128** | **112** |
| `pod-0` | 0 | 0 |
| `music` | **0** | 749 (before tonight) |
| `travel-situations` | **0** | 72 |

**#518 was counting a different pod.** Its 128/112 live entirely inside `pod-0-unrecorded`; the two pods that make up the 1,266 contain **zero draft lines between them**. The two numbers do not disagree — they never overlap at all. The intersection of "#518's 112" and "the approved 1,266" is **empty**, which is the containment that keeps A-105 unrendered.

So the ~1,150 does come from established non-draft lines, and here is the evidence rather than the assertion — the text-authoring dates:

| pod | pod text authored | drafts |
|---|---|---:|
| `music` | **2026-04-21** | 0 |
| `travel-situations` | **2026-04-21** | 0 |
| `pod-0` | 2026-06-10 | 0 |
| `pod-0-unrecorded` | **2026-08-08** | **128** |

The two in-scope pods were written **four months ago** and have simply never had their audio rendered. `pod-0-unrecorded` is last week's translation pass — the thing #518 was inventorying, and the thing A-105 is about. An inventory built around the pod-0 canon was never going to see two April choice pods, which is exactly why the figures looked irreconcilable.

---

## The 397: I still cannot source it, and I am not going to invent a derivation

I searched every combination of up to four live pod quantities — sentence counts, missing-target counts, missing-known counts, draft counts, missing-explainer counts, per pod and pre-render — for anything equal to 397. **There is none.** The nearest accident is `112 + 72 + 72 + 142 = 398`, which is off by one and mixes tracks incoherently, so I do not believe it is the source.

**397 does not correspond to any quantity in the live database.** It should be treated as void rather than reconciled.

---

## What is actually true right now

| | clips |
|---|---:|
| approved scope | 1,266 |
| rendered before the hold | **334** (221 Spanish target, 113 English known) |
| **remaining if you resume** | **932** |
| spent so far | ~$0.28 |
| remaining spend | ~$0.78 |
| `pod-0-unrecorded` rendered | **0 of 112 — still fully excluded** |

The 334 are being verified now — alive on S3, correct voice, decodable, not truncated, plus a 10% ASR sample — and that evidence follows separately. Nothing resumes without your word.
