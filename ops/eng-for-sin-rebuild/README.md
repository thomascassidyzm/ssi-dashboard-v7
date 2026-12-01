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
| wanted | dative + ඕනේ වුණා / වුණේ නෑ (never ඕනේ හිතුනා) | band 0001-0100. |
| must / have to | අනිවාර්යයෙන්ම + V-න්න ඕනේ / dative + V-න්න වෙනවා | kept apart from should (nominative + ඕනේ). shouldn't = V-න්න හොඳ නෑ. |
| I'd like / enjoy / fun | මට ආසයි / රස විඳිනවා / විනෝදයි | like stays කැමතියි. |
| I'm not sure / I don't know | මට විශ්වාස නෑ / මම දන්නේ නෑ | two prompts, two targets. |
| I think X / I think that X | මම හිතන්නේ X / X කියලා මම හිතනවා | S0163 teaches the first. |
| tell / say; ask (S0099) / ask (S0030); truth / true | පවසන්න / කියන්න; විමසන්න / අහන්න; ඇත්ත කතාව / ඇත්ත | bare pairs collided under ZUT. |
| will / I'll / would be | -යි (වැඩ කරයි, වෙයි) / -න්නම් / වෙයි | Gair & Paolillo 1997, potential -යි. |
| was V-ing / used to | V-මින් හිටියා / ඉස්සර + past | කලින් is "early" (S0139); earlier = මීට කලින්. |
| sorry / I'm afraid / excuse me | කණගාටුයි / සමාවෙන්න | the old කනගාටුයි for "afraid" differed from "sorry" only in spelling. |
| don't mind / don't care; no problem | අකමැත්තක් නෑ / කමක් නෑ; ප්‍රශ්නයක් නෑ | |
| too much / too many; so far; in time | ඕනෑවට වඩා; මේ වෙනකම්; වෙලාවට | ඉක්මනින් is "quickly". |
| friend; car; pub; head; brain; busy | යාළුවා; කාර් එක; පබ් එක; ඔළුව; මොළය; බිසී | spoken words (Madura gives the written ones: මිතුරා, කාර්යබහුල). |

## Learner progress
Seed/LEGO/phrase ids, English targets and teaching order are unchanged; only the prompt the learner hears is re-said.
Progress (lego_progress etc.) is keyed by LEGO id and still describes what the learner produces, so nothing migrates.
`docs/pods/pod-migration-protocol.md` governs pod (listening) content, which this job does not touch.

## Intros
Re-said LEGOs that had an intro get `ඉංග්‍රීසියෙන් '<LEGO>' කියන්නේ මෙහෙමයි:` ("In English, '<LEGO>' is said like this:"),
replacing `ඉංග්‍රීසිෙන්. '<old>' ඉතින්. :` (misspelt; quoted the calque). Voice: Sameera — the cast gate refuses
new Thilini audio in this course (VOICE_NOT_CAST), so re-said intros change narrator; untouched intros keep Thilini.

## Authoring rules (every band, every author)
1. **Each row's Sinhala says THAT row's English** — the learner hears the Sinhala and must produce exactly the English beside it.
   Where a LEGO's or phrase's English does not match its seed (e.g. S0352L02 "he can't have it" in "…he wouldn't be able to"),
   translate the row's English anyway; build-band flags the L26 miss and it goes in the band's results as an English-side flag. Never fix English.
2. **Colloquial spoken Sinhala**, as the S0348/S0367/S0420 rewrites in d/dd608ffc; no literary forms where a spoken one exists
   (ගෑනු කෙනා not ස්ත්‍රිය, පිට්ටනිය not ක්‍රීඩාංගනේ for a field). But S15: a row that is already correct and natural is NOT
   rewritten — leave it out of the band file (then its clip stays, free).
3. **LEGO Sinhala = a chunk of the new seed Sinhala** (L26), word order as the seed has it; split chunks take " ... " (ඇයට ... ඕනේ).
   Case/verb suffixes in context are fine (පොත in පොතට). Every phrase under a LEGO carries that LEGO's Sinhala (P17).
4. **ZUT**: one Sinhala prompt → one English target, course-wide. build-band exits 2 on any NEW clash; resolve it (different wording,
   or the established form). Components (C rows) are never played and are exempt, but re-say them so they match their LEGO.
5. **Delete** (`ID | -`) only phrases that are "X කිව්ව" template rows (Sinhala ends in bare කිව්ව, English "said X"/"who said X"),
   and only if the LEGO keeps ≥1 BUILD and ≥2 USE phrases (P10); otherwise re-say it.
6. Lexicon table above is binding; extend it in this README if you settle a new course-wide choice, and cite Madura
   (maduraonline.com/?find=<word>), Wiktionary or Gair & Paolillo (1997) for any non-obvious word in a `# ` comment line in the band file.
7. Held items: seed 226 (determiner redesign held — re-say only calqued Sinhala, flag it); seed 432 ඔයා vs ඔයාට — use the
   grammatically correct form per sentence and cite it.
