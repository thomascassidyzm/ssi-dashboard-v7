# ops/eng-for-sin-rebuild — eng_for_sin Sinhala known side, re-said (cs #198, Kai YES 1 Dec 2026 12:20Z)

Shared work product for the whole-course rebuild (plan: job #673·AM, d/dd608ffc, option C).
The English target side is NOT touched; where an English row is itself wrong it is flagged in the band results.

## What is here
- `bands/NNNN-NNNN.txt` — the AUTHORED Sinhala, one band per file. `ID | new Sinhala`, `ID | -` deletes a phrase
  (an "X කිව්ව" template row). Rows not listed stay as they are. A LEGO's debut phrase follows its LEGO automatically.
  **Hand-authored; nothing regenerates it.**
- `bands/*.plan.json` — `tools/build-band.cjs` output: text ops (expect = snapshot), clip texts, flags. Regenerated.
- `bands/*.clips.json` — what Popty's audio door answered per text (library / rendered, audioId, chars). The record of spend; do not delete.
- `bands/*.changeset.jsonl` — `tools/assemble-band.cjs` output: text op + `audio.link` pairs. Regenerated from plan + clips.
- `bands/*.applied.jsonl` — edit-batch ledger with undo file names. The record of what went live; do not delete.

## Pipeline (no DB access anywhere: reads are Popty script-view, writes are Popty edit-batch / audio render)
1. Snapshot: `GET /api/production/eng_for_sin/script-view?seedStart=&seedEnd=` (≤50 seeds) → `~/ssi-evidence/ssi-dashboard-v7/ops/eng-for-sin-rebuild/snap/`.
2. `node tools/dump-band.cjs A B` → authoring sheet. Author `bands/A-B.txt`.
3. `node tools/build-band.cjs bands/A-B.txt` → validation (exit 2 on a NEW ZUT clash or unknown id) + plan.
4. `node tools/render-band.cjs bands/A-B.plan.json --only known` → every new known text via `POST /api/audio/render` (library first, Sameera).
5. `node tools/assemble-band.cjs bands/A-B.plan.json --post dry` then `--post apply` (≤100 ops/request, pairs kept together).
6. `node tools/render-band.cjs bands/A-B.plan.json --only presentation` → re-said intros, the door binds each to its LEGO.
7. `node tools/verify-band.cjs A B` → re-reads live: no old text left, no null known link on a changed row.
8. `node tools/course-optimization/queue-audio-pass.cjs eng_for_sin --reason "<band>"`.

## Controlled known language (course-wide; every band follows it)
| English | Sinhala | why |
|---|---|---|
| he / she | ඔහු / ඇය (ඔහුට / ඇයට dative) | colloquial එයා is gender-neutral (Wiktionary එයා: "he, she", informal; formal ඔහු/ඇය). One prompt for "he" and "she" breaks ZUT (K2), so the gendered pair stays. |
| want (to V) | dative + V-න්න ඕනේ; past ඕනේ වුණා; neg ඕනේ නෑ / ඕනේ වුණේ නෑ | dative-subject desire (Gair & Paolillo 1997, dative subjects). Replaces ඕනෑකමින් … ඕනේ, "ඕනේ කළා", -න්නේ/-න්නයි + ඕනේ. |
| need | dative + අවශ්‍යයි / අවශ්‍ය වුණා | Madura "need": අවශ්‍යව පවතිනවා; already the course's "I need" (S0044). Kept apart from ඕනේ so want ≠ need (ZUT). |
| should | nominative + V-න්න ඕනේ | nominative + ඕනේ = obligation, dative + ඕනේ = desire. |
| like / liked | කැමතියි / කැමති වුණා (object in dative: පොතට) | replaces ලෙයිකයි ("liked" spelt in Sinhala). |
| heard | dative + ඇහුණා (මට ඇහුණා) | Madura "hear": ඇසෙනවා (involitive); ඇහුවා is "asked". |
| said that X | X කියලා <subj> කිව්වා | replaces bare "<subj> කිව්ව X". |
| a lot / very / at all / rather | ගොඩක් / හරිම / කොහෙත්ම / තරමක් | replaces bare ගොඩ. |
| old (thing / person) | පරණ / වයසයි | Madura "old": පරණ, වයසක; පරාණ is not listed. |
| to V | V-න්න | the -න්නයි / -න්නේ forms were calques of "to". |

## Learner progress
Seed/LEGO/phrase ids, English targets and teaching order are unchanged; only the prompt the learner hears is re-said.
Progress (lego_progress etc.) is keyed by LEGO id and still describes what the learner produces, so nothing migrates.
`docs/pods/pod-migration-protocol.md` governs pod (listening) content, which this job does not touch.

## Intros
Re-said LEGOs that had an intro get `ඉංග්‍රීසියෙන් '<LEGO>' කියන්නේ මෙහෙමයි:` ("In English, '<LEGO>' is said like this:"),
replacing `ඉංග්‍රීසිෙන්. '<old>' ඉතින්. :` (misspelt; quoted the calque). Voice: Sameera — the cast gate refuses
new Thilini audio in this course (VOICE_NOT_CAST), so re-said intros change narrator; untouched intros keep Thilini.
