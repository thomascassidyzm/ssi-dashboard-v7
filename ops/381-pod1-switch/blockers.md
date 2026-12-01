# cs #381 — Pod 1 231 switch, 9 cleaner courses: HELD, 0 chars (1 Dec ~17:45Z)

0 TTS characters, 0 clips rendered, 0 links, 0 text edits, 0 pods switched. No night run armed.

Courses worked: 9 — eng_for_ara, eng_for_hin, eng_for_ita, eng_for_kor, eng_for_por, eng_for_zho,
eus_for_spa, spa_for_jpn, zho_for_jpn. eng_for_spa skipped (with Kai). Live estate-map (17:31Z):
all nine (and eng_for_spa) serve the 142-line `pod-1`; none is on 231.

## The block every course hits: the cast step cannot be done

`pod-switchover.cjs` refuses all nine for 30 uncast characters and names
`pod1-percall-recast.cjs --pod=<course>:pod-1-231 --apply` as the fix. The recast dry run
refuses all nine too (QA copy 1 Dec 03:30):

    BLOCKED: exchange graph is NOT bipartite: Narrator — Interlocutor;
             two voices cannot reach zero without a script rewrite

The recast tool casts exactly TWO voices (its August design). The 231-line script has an
odd exchange cycle around Narrator/Interlocutor, so no two-voice cast has zero same-voice
exchange pairs, and the switchover's cast gate will not take a non-zero count without
`--accept-uncast-pod` (forbidden here). eng_for_ita and eng_for_por would also need 10 and 61
clips re-voiced under the tool's proposed cast; the other seven have no voiced clips at all.

- **6 English-target courses**: English pod lines may only be Charlotte or Tom-006
  (r-2026-11-08). With two voices an odd cycle cannot reach zero, whatever tool is used.
  This is the same conflict as eng_for_spa, so they are held with it.
- **eus_for_spa, spa_for_jpn, zho_for_jpn**: a third voice would satisfy the gate (it allows
  any number of voices), but no committed tool writes a 3+ voice cast under Kai's pod voice
  rule, and there is no Popty route that writes `listening_pods.speakers`.

## Access gaps found (separate from the cast)
- `pod1-percall-recast.cjs` has no `@db-live-write` marker, so the surface guard runs it on the
  read-only QA copy. It also writes `courses.voice_config`, which the `agent_script` login is
  refused. There is no Popty route for it. Even a recast that worked could not be applied live by
  an agent today.
- Sibling linking (`link-pod-from-siblings.cjs`) has the same lack of marker. Popty's
  `link-clip` route takes pod sentences one slot at a time and could do it.
- The switchover itself has a door: `POST /api/admin/pods/:course/switchover` (pods key).

## Other blockers per course (switchover dry run, QA copy)
| course | no target audio | no known audio | off-canon lines |
|---|---|---|---|
| eng_for_ara | 231 | 231 | 2 |
| eng_for_hin | 231 | 231 | 2 |
| eng_for_ita | 0 | 6 | 2 |
| eng_for_kor | 231 | 231 | 2 |
| eng_for_por | 0 | 20 | 2 |
| eng_for_zho | 231 | 231 | 2 |
| eus_for_spa | 231 | 231 | 2 |
| spa_for_jpn | 231 | 231 | 2 |
| zho_for_jpn | 231 | 231 | 2 |

For eus_for_spa / spa_for_jpn / zho_for_jpn the 2 off-canon lines are in Basque, Spanish and
Chinese, not English, so the ruling "take English's canonical text" does not cover them.

## What would unblock it
1. A ruling for English pods: what to do about the odd cycle with two voices (a third English
   voice, accept the pair, or a script change around Narrator/Interlocutor). That one ruling
   covers eng_for_spa as well.
2. A cast tool that writes a 3+ voice cast under Kai's voice rule, landed as a Popty route
   (or with `@db-live-write`, reviewed).
3. Then: canonical text edits (`pod.line.text`), sibling links via `link-clip`, renders for the
   holes, switchover through the pods route.
