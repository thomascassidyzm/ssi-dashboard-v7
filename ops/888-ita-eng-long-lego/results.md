# Italian for English: long-LEGO splits (cs #894): results

On 2 Dec (12:29Z) Kai said YES to the 20 splittable LEGOs in the cs #459 family-5 plan. **19 were applied and 1 is held.** Every slot in every touched seed reads back with audio (0 silent), and every row contains its whole LEGO (P17). Audio used **11,878 characters** (cap 15,000), including 780 on S0130 clips that are recorded but unused. Every new clip is in the course cast voice, except for target clips that the library already held.

Listening page (UNHEARD, 152 Italian clips and intros): https://watson.saysomethingin.app/k/wEb3yrBeQMe9b5mm684QUz/d/922a5e23

"rows added" counts each new LEGO's bare-LEGO row plus the new practice sentences. The bare row costs 0 characters because it reuses the LEGO's own clips.

| LEGO | split | result | detail | rows moved | rows added | chars |
|---|---|---|---|---|---|---|
| S0050L03 | il più velocemente possibile → possibile + il più velocemente | applied | events 486e138f | 7 | 10 | 708 |
| S0073L02 | ho ancora di più da imparare → ho ancora di più da + (taught) imparare | applied | events c1a26dc3 | 0 | 1 | 94 |
| S0103L01 | non stiamo provando a sentire → non stiamo provando a + sentire | applied | events 844f9183, d038e403 | 13 | 11 | 1090 |
| S0106L03 | dobbiamo solo lavorare sodo → dobbiamo solo + lavorare sodo | applied | events 86000731, d093c84d | 9 | 12 | 1026 |
| S0127L02 | non è per questo che volevo → non è per questo che + (taught) volevo | applied | events fb571fc2 | 0 | 1 | 38 |
| S0129L01 | felice che tu stia parlando così bene → felice che tu stia + parlando così bene | applied | events c4df7619 | 10 | 7 | 675 |
| S0130L01 | è stata una sorpresa perché | **held** | changed live since the plan: #987·AN (Kai's "it was" ruling) made it "era una sorpresa perché", so the plan's *è stata* rows no longer fit. As a result S0421L01 does NOT become a repeat. Its clips were already recorded in run 1, before the hold (they are now in the library, unused) | 0 | 0 | 780 |
| S0146L02 | da quando abbiamo provato a sistemarlo → da quando abbiamo provato + a sistemarlo | applied | events e96fbfb6, 0813cc9b | 12 | 9 | 1003 |
| S0193L01 | mi dispiace, ma sono troppo occupato → mi dispiace, ma + sono troppo occupato | applied | events 32d63228, 26bbee9c | 11 | 12 | 954 |
| S0206L01 | mi piace l'occasione di fare pratica parlando → mi piace l'occasione di + (taught) fare pratica parlando | applied | events ca374291 | 0 | 1 | 112 |
| S0224L01 | ha appena cominciato a imparare → ha appena cominciato a + (taught) imparare | applied | events d5537f41 | 0 | 1 | 108 |
| S0228L01 | cominciato a fare pratica parlando → cominciato a + (taught) fare pratica parlando | applied | events 500bf231 | 0 | 1 | 34 |
| S0230L01 | un giovane uomo che vuole lavorare → un giovane uomo + che vuole lavorare | applied | events 28869818 | 9 | 10 | 876 |
| S0234L02 | che lavora con tuo fratello → che lavora + con tuo fratello | applied | events 84f81fce, 6a4a639b | 11 | 11 | 1087 |
| S0235L01 | che ha detto che voleva dirti → che ha detto che + voleva dirti | applied | events 6b52b375, deb56899 | 11 | 12 | 1378 |
| S0236L01 | che ha detto che stava per provare ad → (taught) che ha detto che + stava per provare ad | applied | events 43fe7729 | 0 | 1 | 110 |
| S0288L01 | alla maggior parte delle persone → alla maggior parte delle + (taught) persone | applied | events 1516ff2e | 0 | 1 | 79 |
| S0293L01 | scoprire dove ha intenzione di → (taught) scoprire + dove ha intenzione di | applied | events f70ac4ef | 0 | 1 | 85 |
| S0485L01 | niente mi renderebbe più felice → niente mi renderebbe + più felice | applied | events efcd2656 | 9 | 10 | 988 |
| S0599L01 | sarei stato felice di guidare → sarei stato + felice di guidare | applied | events e848831d | 9 | 10 | 653 |
| **total** | | **19 applied, 1 held** | | **111** | **122** | **11878** |

## Where this differs from the plan, and why
- **14 planned sentences were not written as planned.**
  - 11 were dropped:
    - one did not contain its LEGO (P17);
    - one had *felici* where the LEGO has *felice*;
    - one used the indicative after *nessuno che*;
    - the rest used English the learner has not been taught by that seed (he's, she's, told, really, been, spoke, practising, listen).
  - 3 had their English re-worded: "it isn't possible" became "it's not possible", because *isn't* is not taught until seed 127.
  - The full list with reasons is in Popty at ops/888-ita-eng-long-lego/decisions.cjs.
- **S0106L03's English follows Kai's need-to/have-to ruling.** #897·AN had already changed *dobbiamo solo* to "we just have to", so the halves and the new rows say "have to". The Italian is as planned.
- **Taught halves go after the seed's other LEGOs.** No existing LEGO is renumbered, so no learner's progress moves. In S0236 and S0293 the taught half is therefore listed after the new one.
- **When both halves are new, the old rows moved to the new second-half LEGO with their own clips.** So did any row of a later LEGO in the same seed that contains the second half (S0103: 2, S0485: 1, S0599: 1). Each new LEGO also gets a bare-LEGO row, as is normal in this course.
- **English clips are in the course voice.** For a short time S0073L02's "I've got more to" was linked to an Azure clip from ron_for_eng. Kai's room ruled against that, so the line was re-recorded in the course voice (16 characters) and re-linked. After that, any English line that already existed only in other voices was re-recorded under Kai's approval.
- **The "possible" intro (S0050L03)** already had an xAI take, and Popty refused to record it again until it was given Kai's approval. It is now in the course voice.

## Gaps
- **S0130L01 is held** (see the table). Splitting it now means re-deriving its new sentences with *era*, which is Kai's call.
- **S0106L01's intro slot was already silent before this job and is still silent.** This job did not touch L01.
- **O12, the course-wide English check:** every phrase that uses a new half's English was checked. Only two places use different Italian, and both are correct inflections:
  - "possible" → *possibili* (18 rows, plural agreement, S0325 onwards);
  - one female take of "I'm too busy" → *occupata*.
- **course_round_index:** I have no Popty route to refresh this view. Popty's own pipeline refreshes it when LEGOs change. The readbacks come from the live seeds route.
- **Audio pass:** queued (pending request c63b4205).
- **Phrase ids:** the tool set the labels itself, following Popty's B/U pattern, because phrase.insert requires an id.
- **Writer limit:** from the S0293 batch onwards, every batch waited until there were fewer than 3 other writers and the load gate was not red. The first four splits ran before that check existed, but they ran one at a time.
