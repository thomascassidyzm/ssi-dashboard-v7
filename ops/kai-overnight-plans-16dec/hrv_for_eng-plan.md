# hrv_for_eng — fix plan (cs #884, for Kai's review Wed 16 Dec)

**Read-only plan. Nothing was applied, rendered or written.** Data: nightly copy `ssi_copy_20261215t033000z`, built 2026-12-15T04:11:54Z, read with the committed `ops/paid-cleanup-scan-447/copy-read.cjs dump`, which reads the copy only. Families come from `ops/paid-cleanup-scan-447/detect.cjs` and the three LEGO-check detectors (`silent_lego`, `zut_lego` via `normalizeForZUT`, `component_not_in_lego`), run unchanged over the dump file. Edits made on live after the copy time are not seen. Kai's own decision log for this course (`ops/hrv-want/decisions.tsv`, the hoću→želim switch, 948 rows) was checked first (R0.8).

**Course shape:** 654 seeds, 1,385 LEGOs, 15,667 rows. Audio exists for seeds 1-300 only. All 723 LEGOs past 300 have no clips and no debut row, so changes past 300 cost **0 chars and are made at build time**.

**How chars are counted:** Cartesia only. They were counted, never rendered or dry-run. A changed known side costs len(known). A changed target side costs len(target) × the voices present. A new row costs known + 2×target.

**Kai's one call: apply items 1-8 as written, Y/N?** Items 9-13 need a ruling per item. Items 14-15 need no fix; they are listed so they are not raised again.

## Summary

| # | item | rows | Cartesia chars |
|---|---|---|---|
| 1 | *će/ću … pitat* → **pitati** (truncated infinitive only before the auxiliary) | 11 | 574 |
| 2 | Three LEGOs glossed just 'he' (S0223L01, S0233L03, S0290L01) | 4 (known) | 51 |
| 3 | S0025L04 component 'you want = želiš' (side-effect of the hoću→želim sweep) → **hoćeš** | 1 | 10 |
| 4 | Rows missing their LEGO: S0114L03U02 ('better' under *lošije*), S0173L01U02/U05 | 3 | 141 |
| 5 | S0204L01: build 'I wanted to = htio sam da'; use row *pomogneš o tome* ('with that' = *s tim*) | 2 | 73 |
| 6 | Duplicate rows (delete the twin) | 2 deletes | 0 |
| 7 | Missing clips S0065L01U06 (all 3), S0270L02B02 (target1) | 2 | 51 |
| 8 | Seed sentence never played as a row, seeds 1-300 | 114 new | 12,938 |
| 8b | Past 300: 229 seeds unplayed; 723 LEGOs with no debut row; ZUT 'she was right' | build-time | 0 |
| 9 | *vježbati* used in 39 rows before its debut at S0206; 18 rows say *vježbati govoriti* | Kai | 0 until ruled |
| 10 | *žele* used in 9 rows (S0200-S0204) before its debut at S0209 | Kai | ≤530 |
| 11 | Duplicate debuts (11), incl. S0246L01/L02 = S0204L01/L02 again | Kai | 0 (flag change) |
| 12 | ZUT pairs: case/gender forms and synonym pairs (14) | Kai | 0 until ruled |
| 13 | Grammar for a native read: same-subject *htio sam da* + present; seeds 44/114/115 | Kai | ≤~400 |
| 14 | 'Untaught' hits that are artefacts (mi/ti/ja homographs, moju, nečim) | 0 | 0 |
| 15 | Pronoun components, empty-known *li/se* components, article drift, ~180 not-in-seed glosses | 0 | 0 |
| | **total (1-8)** | **~135 rows ≤300 + build-time** | **≈ 13,840 (Cartesia), 0 other providers** |

## 1. *pitat* after the auxiliary → *pitati* (11 rows, 574 chars)

In Croatian the future tense drops the infinitive's final *-i* only when the infinitive comes **before** the auxiliary (*pitat ću*). When the auxiliary comes first, the full infinitive is required (*ću pitati*, *će te pitati*). The LEGOs (*pitat ću*, *pitat će*) are correct. These rows are wrong (confidence: high):

| row | known | current → proposed |
|---|---|---|
| S0176L01 build | I think I'll ask | mislim da ću pitat → **mislim da ću pitati** |
| S0176L01 use | I think I'll ask what that was | mislim da ću pitat što je to bilo → **mislim da ću pitati što je to bilo** |
| S0176L02 use | I said I'll ask him | rekao sam da ću ga pitat → **rekao sam da ću ga pitati** |
| S0177L01 use | I said I'll ask her | rekao sam da ću je pitat → **rekao sam da ću je pitati** |
| S0223L01 use | they told me he's going to ask you at the weekend | rekli su mi da će te pitat vikendom → **rekli su mi da će te pitati vikendom** |
| S0223L01 use | we know he's going to ask you | znamo da će te pitat → **znamo da će te pitati** |
| S0226L01 use | that man is going to ask you tomorrow | taj čovjek će te pitat sutra → **taj čovjek će te pitati sutra** |
| S0229L01 build | that woman will ask | ta žena će pitat → **ta žena će pitati** |
| S0229L01 use | that woman is going to ask you tomorrow | ta žena će te pitat sutra → **ta žena će te pitati sutra** |
| S0239L01 use | my mother is going to ask you tomorrow | moja mama će te pitat sutra → **moja mama će te pitati sutra** |
| S0240L01 use | my father is going to ask you tomorrow | moj tata će te pitat sutra → **moj tata će te pitati sutra** |

## 2. LEGOs glossed only 'he' (51 chars, known side only)

The prompt 'he' leads to three different targets, so ZUT fails three times. Each gloss lost its verb.

| LEGO | current | proposed known | evidence |
|---|---|---|---|
| S0223L01 | he = pitat će | **he's going to ask** (debut + build row 'he') | seed: He's going to ask you tomorrow; component 'will ask = pitat' |
| S0233L03 | he = poznaje | **she knows** | every row under it says 'she knows'; seed 'who knows your sister' (*koja*) |
| S0290L01 | he = zna | **he knows** | seed 'if he knows the answer' |

Knock-on for Kai: S0233L03 'she knows = poznaje' and S0290L01 'he knows = zna' pass ZUT but carry the *znati/poznavati* pair (see item 12).

## 3. S0025L04 component 'you want = želiš' → **'you want = hoćeš'** (10 chars)

The LEGO is *hoćeš li*, which Kai's decision log keeps as future ('keep-future: hoćeš li', decisions.tsv line 88). The hoću→želim sweep rewrote its component to *želiš*, which is not part of *hoćeš li*. Only the target side changes.

## 4. Rows that do not contain their LEGO (141 chars)

| row | current | proposed |
|---|---|---|
| S0114L03U02 (LEGO worse = lošije) | I think that I'm doing a little better = mislim da mi ide malo bolje | **I think that I'm doing a little worse = mislim da mi ide malo lošije** (95) |
| S0173L01U02 (LEGO mogu i sam) | I think I can do it on my own = mislim da mogu to raditi sam | target → **mislim da to mogu i sam** (46) |
| S0173L01U05 | I wanted to do it on my own. = htio sam to raditi sam | **delete** (the LEGO is first person present; no natural row with *mogu i sam* replaces it) |

Kai call alongside: the S0173L01 gloss 'I can on my own' is not English. The seed says 'I can manage on my own', so the gloss could become **I can manage on my own** (all 11 rows' known side, ~250 chars).

## 5. S0204L01 'I wanted her to = htio sam da' (73 chars)

- Build row 'I wanted to = htio sam da': known → **I wanted her to** (15). As it stands it teaches 'I wanted to' = *htio sam da*, which clashes with 'I wanted to' = *htio sam* + infinitive everywhere else.
- Use row 'I wanted you to help me with that = htio sam da mi pomogneš **o tome**': *o tome* means 'about that'. Target → **htio sam da mi pomogneš s tim** (58).

## 6. Duplicate rows (delete, 0 chars)

- S0150L02U01 = S0150L02B02 'can you tell me what your name is? = možeš li mi reći kako se zoveš?'
- S0173L01U01 = S0173L01B02 'no thank you, I can on my own = ne hvala, mogu i sam'

## 7. Missing clips (51 chars)

S0065L01U06: all three clips are missing (15 + 2×9). S0270L02B02 'I don't want to be late = ne želim zakasniti': target1 is missing (18).

## 8. Seed sentence never played as a row, seeds 1-300 (114 seeds, 12,938 chars)

Fix (the same as glg): add the seed sentence as the last build row of its last new LEGO. Seeds 44, 114 and 115 should be corrected first (item 13).

| seed | known = target |
|---|---|
| 3 | how to speak as often as possible. = kako govoriti što češće. |
| 4 | how to say something in Croatian = kako reći nešto na hrvatskom |
| 5 | I'm going to practise speaking with someone else. = Vježbat ću razgovarati s nekim drugim. |
| 7 | I want to try as hard as I can today. = Želim pokušati što više mogu danas. |
| 15 | And I want you to speak Croatian with me tomorrow. = I želim da govoriš hrvatski sa mnom sutra. |
| 16 | He wants to come back with everyone else later on. = Želi se vratiti sa svima ostalima malo kasnije. |
| 20 | You want to learn his name quickly. = Želiš brzo naučiti njegovo ime. |
| 21 | Why are you learning her name? = Zašto učiš njezino ime? |
| 22 | Because I want to meet people who speak Croatian. = Jer želim upoznati ljude koji govore hrvatski. |
| 23 | I'm going to start talking more soon. = Uskoro ću početi više pričati. |
| 26 | I like feeling as if I'm nearly ready to go. = Volim se osjećati kao da sam skoro spreman otići. |
| 32 | Did you want to show me something? = Jesi li mi htio nešto pokazati? |
| 41 | I feel okay, but I'm starting to feel tired. = Osjećam se dobro, ali počinjem se osjećati umorno. |
| 43 | I wasn't thinking about how to answer. = Nisam razmišljao o tome kako odgovoriti. |
| 44 | Or if I need to improve. = Ili ako trebam poboljšati se. |
| 46 | But I don't worry about making mistakes. = Ali se ne brinem zbog grešaka. |
| 48 | I don't care about making mistakes. = Nije mi stalo do grešaka. |
| 50 | I'm not trying to finish as quickly as possible. = Ne pokušavam završiti što brže. |
| 51 | I enjoy doing interesting things with my friends. = Volim raditi zanimljive stvari s prijateljima. |
| 56 | So I can remember how to say a few words. = Da se mogu sjetiti kako reći nekoliko riječi. |
| 59 | I know how to do what I need to do next week. = Znam kako napraviti što trebam napraviti sljedećeg tjedna. |
| 66 | It's not difficult to find the answer. = Nije teško pronaći odgovor. |
| 70 | She didn't want to tell me where it was. = Nije mi htjela reći gdje je to. |
| 71 | We didn't want to let anyone hear the truth. = Nismo htjeli pustiti nikoga da čuje istinu. |
| 73 | Thank you very much, but I've got more to learn. = Hvala lijepa, ali imam još što naučiti. |
| 75 | Have you got more to learn? = Imaš li još što naučiti? |
| 76 | I'm very happy with how much I've learnt already. = Jako sam zadovoljan koliko sam već naučio. |
| 79 | When did you start to learn? = Kad si počeo učiti? |
| 86 | It wasn't possible, unfortunately. = Nije bilo moguće, nažalost. |
| 87 | They are people I don't know. = To su ljudi koje ne poznajem. |
| 88 | I'm not ready to talk to people I don't know yet. = Još nisam spreman razgovarati s ljudima koje ne poznajem. |
| 89 | I think that I've done a lot in a short time. = Mislim da sam puno napravio u kratkom vremenu. |
| 90 | If you can speak more slowly that would be great. = Ako možeš govoriti sporije, bilo bi odlično. |
| 91 | It's difficult to think quickly enough to answer in time. = Teško je dovoljno brzo razmišljati da odgovoriš na vrijeme. |
| 92 | I'd like to keep on doing this for a while. = Htio bih nastaviti raditi ovo neko vrijeme. |
| 93 | It's time to go now. = Sada je vrijeme da idemo. |
| 94 | This is the only way it will work. = Ovo je jedini način na koji će to funkcionirati. |
| 96 | No I'm not ready yet, I need a little more time. = Ne, još nisam spreman, trebam malo više vremena. |
| 97 | Yes I'm ready to go as soon as you want. = Da, spreman sam ići čim želiš. |
| 98 | I should consider playing something else. = Trebao bih razmisliti o igranju nečeg drugog. |
| 101 | I'm enjoying finding out more about this language. = Volim saznati više o ovom jeziku. |
| 102 | We're trying to say that it's not like that. = Pokušavamo reći da nije tako. |
| 103 | We're not trying to hear many more words. = Ne pokušavamo čuti puno više riječi. |
| 105 | That is why he didn't know the answer. = Zato nije znao odgovor. |
| 106 | We don't need to feel happy, we just need to work hard. = Ne trebamo se osjećati sretno, samo trebamo raditi marljivo. |
| 107 | We hoped to see what you were doing. = Nadali smo se vidjeti što radiš. |
| 108 | We didn't expect to wake up in the middle of the night. = Nismo očekivali probuditi se usred noći. |
| 109 | We must work hard to learn a lot of new words. = Moramo marljivo raditi da naučimo puno novih riječi. |
| 110 | We're friends, and after we finish I'd like to relax. = Prijatelji smo, i nakon što završimo htio bih se opustiti. |
| 114 | I feel as if I'm doing worse today than yesterday. = Osjećam kao da mi ide lošije danas nego jučer. |
| 115 | I don't feel as if I'm ready to have a conversation. = Ne osjećam kao da sam spreman za razgovor. |
| 116 | This isn't the best choice I could make. = Ovo nije najbolji izbor koji mogu napraviti. |
| 117 | I'm definitely doing better than I was last time we talked to each other. = Definitivno mi ide bolje nego zadnji put kad smo razgovarali. |
| 118 | I feel better than I felt when we were in the pub. = Osjećam se bolje nego kad smo bili u pubu. |
| 121 | It's unusual that you don't like to use your car. = Neobično je da ne voliš koristiti auto. |
| 122 | It's starting to feel easier and I'm excited about how it's going. = Počinje biti lakše i uzbuđen sam kako ide. |
| 124 | I thought that was a good idea. = Mislio sam da je to dobra ideja. |
| 127 | That isn't why I wanted to see you. = To nije razlog zašto sam te htio vidjeti. |
| 129 | I'm so happy that you're doing so well. = Tako sam sretan što ti ide tako dobro. |
| 130 | That was a surprise, because he's my friend. = To je bilo iznenađenje, jer je on moj prijatelj. |
| 133 | You get to know someone very well when you work together. = Upoznaš nekoga jako dobro kad radite zajedno. |
| 134 | It's not a problem when you work at something difficult with them. = Nije problem kad s njima radiš nešto teško. |
| 137 | It's more important to talk often than to be perfect. = Važnije je često pričati nego biti savršen. |
| 138 | This was where my friend wanted to meet us. = Ovo je mjesto gdje se moj prijatelj htio naći s nama. |
| 140 | I'm sorry that I can't see what you're trying to show me. = Žao mi je što ne vidim što mi pokušavaš pokazati. |
| 141 | No problem. Everything is okay. = Nema problema. Sve je u redu. |
| 142 | That's very kind of you and I'm grateful to you for helping. = To je jako ljubazno od tebe i zahvalan sam ti što mi pomažeš. |
| 143 | It's the same thing as we were talking about earlier. = To je ista stvar o kojoj smo pričali ranije. |
| 147 | She was very kind when she saw me feeling nervous. = Bila je jako ljubazna kad me vidjela nervoznog. |
| 148 | He wasn't very patient when I couldn't answer. = Nije bio baš strpljiv kad nisam mogao odgovoriti. |
| 158 | Let's talk about something else. = Pričajmo o nečem drugom. |
| 165 | But I'm not sure if it's true. = Ali nisam siguran je li to istina. |
| 167 | What do you need to do tomorrow afternoon? = Što trebaš napraviti sutra poslijepodne? |
| 168 | And then I'll be able to come and help later on. = I onda ću moći doći i pomoći malo kasnije. |
| 169 | What do you want me to do? = Što želiš da napravim? |
| 173 | No thank you I can manage on my own. = Ne hvala, mogu i sam. |
| 174 | Can you understand what I'm saying? = Razumiješ li što govorim? |
| 180 | I'd like to read my book for a while. = Htio bih čitati svoju knjigu neko vrijeme. |
| 181 | But I have to take my mother to the doctor. = Ali moram odvesti mamu kod liječnika. |
| 183 | No I'm afraid I haven't seen them. = Ne, nažalost ih nisam vidio. |
| 187 | I'm happy so far. = Zasad sam zadovoljan. |
| 188 | So I don't need to change. = Tako se ne trebam mijenjati. |
| 190 | Do you mind if I ask you some questions? = Smeta li ti ako ti postavim nekoliko pitanja? |
| 191 | No I don't mind at all. = Ne, uopće mi ne smeta. |
| 193 | I'm sorry but I'm too busy today. = Žao mi je, ali danas sam previše zauzet. |
| 204 | I wanted her to help you to deal with the arrangements. = Htio sam da ti pomogne s organizacijom. |
| 205 | I've forgotten the word I was trying to say. = Zaboravio sam riječ koju sam pokušavao reći. |
| 206 | I enjoy the chance to practise speaking with you. = Volim priliku vježbati govorenje s tobom. |
| 207 | You've done what you needed to do. = Napravio si ono što si trebao napraviti. |
| 211 | They told us that they didn't want to explain. = Rekli su nam da nisu htjeli objasniti. |
| 215 | I went out on Saturday night. = Izašao sam u subotu navečer. |
| 218 | I didn't do much on Sunday. = Nisam puno radio u nedjelju. |
| 219 | It was nice to relax for a while. = Bilo je lijepo opustiti se neko vrijeme. |
| 223 | He's going to ask you tomorrow. = Pitat će te sutra. |
| 224 | He's just started to learn. = Upravo je počeo učiti. |
| 226 | The man is trying to help me. = Taj čovjek mi pokušava pomoći. |
| 236 | I know someone who said that she was going to try to help. = Poznajem nekoga tko je rekao da će pokušati pomoći. |
| 238 | He wanted you to tell me yesterday. = Htio je da mi kažeš jučer. |
| 239 | My mother likes to read. = Moja mama voli čitati. |
| 241 | I don't want to give it to him. = Ne želim mu to dati. |
| 245 | I'm happy with how much I've done in a short time = Zadovoljan sam koliko sam napravio u kratkom vremenu. |
| 252 | When will you be ready to start? = Kad ćeš biti spreman početi? |
| 260 | I don't have the faintest idea. = Nemam pojma. |
| 264 | An old man. = Stariji čovjek. |
| 265 | A friend. = Prijatelj. |
| 268 | Yes she sent me two emails last week. = Da, poslala mi je dva emaila prošlog tjedna. |
| 271 | Would you like to come with us next month? = Bi li htio doći s nama sljedećeg mjeseca? |
| 275 | Longer. = Dulje. |
| 276 | No I can stay here for a little longer. = Ne, mogu ostati ovdje još malo dulje. |
| 277 | Yes I've got an important meeting early next week. = Da, imam važan sastanak rano sljedećeg tjedna. |
| 278 | Did you have to finish everything last night? = Jesi li morao završiti sve sinoć? |
| 280 | No I only had to do the most important job. = Ne, morao sam napraviti samo najvažniji posao. |
| 282 | No that's not a problem. = Ne, to nije problem. |
| 290 | I wonder if he knows the answer. = Pitam se zna li on odgovor. |

## 8b. Past seed 300 (0 chars, fixed in text before the audio build)

- 229 seeds (301-654) are never played as a row. The fix is the same as item 8.
- None of the 723 LEGOs past 300 has a lego_debut row (S0301L01 onward). This looks like the shape of an unbuilt stretch, but it needs confirming before the audio build.
- ZUT: 'she was right' → *je u pravu* (S0387L02) · *bila je u pravu* (S0543L02U08). The S0387L02 gloss needs its tense checked.
- Duplicate debut: S0624L01 'yes = da', first debuted at S0308L01.

## 9. *vježbati* before it is taught — Kai's call (R0.2/R0.1)

*vježbati* debuts as a component of S0206L03 'practise speaking = vježbati govorenje'. 39 rows from S0007 to S0115 already use it (e.g. S0007L02U03 *želim vježbati govoriti što više mogu*), and seed 5 has *Vježbat ću razgovarati*. Of those rows, 18 use *vježbati govoriti / pričati* (practise + infinitive), where the LEGO itself uses the noun (*vježbati govorenje*). Standard Croatian prefers the noun; this needs a native read. Options: (a) bring in a debut 'to practise = vježbati' at seed 5 (a LEGO insert, which is Kai's signed go); (b) rewrite the 39 rows without it (~2,500 chars, counted roughly). No change is proposed until Kai rules.

## 10. *žele* before S0209 — Kai's call (≤530 chars)

Rows S0200L01B02 to S0204L02U03 (9 rows) use *kažu da žele…* ('they say they want'), but 'they want = žele' debuts at S0209L01. Options: debut it earlier (insert), or rewrite the 9 rows (≤530 chars).

## 11. Duplicate debuts (is_new=true twice) — Kai's call

| second | first | pair |
|---|---|---|
| S0091L03 | S0037L04 | to think = razmišljati |
| S0129L01 | S0102L02 | like that = tako |
| S0200L04 | S0091L05 | in time = na vrijeme |
| S0206L01 | S0026L01 | I like = volim |
| S0221L03 | S0168L01 | then = onda |
| S0240L04 | S0019L04 | to talk = pričati |
| S0246L01 | S0204L01 | I wanted her to = htio sam da |
| S0246L02 | S0204L02 | help you = ti pomogne |
| S0251L03 | S0110L02 | we finish = završimo |
| S0271L01 | S0168L02 | to come = doći |

The default is that the second one becomes not-new (P25 is not breached; this goes new→not-new). Also, S0207L01 'you've done = napravio si' and S0257L01 'I like = sviđa mi se' are not-new but were never debuted. S0257 clashes with 'I like = volim' (item 12).

## 12. ZUT pairs — per-pair ruling (no change proposed)

The rule already made applies: the same English for two target words is decided per pair (merge / differentiate / keep with context).

- **Case/gender forms of one word:** kind = ljubazno (S0142L01) / ljubazna (S0147L02); my = moj (S0197L01) / moja (S0198L01); one = jednu (S0217L02) / jedan (S0295L01); the answer = odgovor (S0066L03) / odgovora (S0232L03); next week = sljedećeg tjedna (S0059L03) / sljedeći tjedan (S0186L03); him = ga (S0176L02) / mu (S0241L01); her = je (S0177L01) / joj (S0242L01). A suggestion: differentiate by context in the gloss ('to him' for *mu*, 'to her' for *joj*, as S0032L02 already does with 'to me = mi').
- **Synonym/aspect pairs:** I like = volim / sviđa mi se (S0026L01, S0257L01); I know = znam / poznajem (S0059L01, S0085L01); to take = uzimati / odvesti (S0027L02, S0181L02; *odvesti* = take someone somewhere); to ask = pitati / zamoliti (S0030L02, S0212L01; *zamoliti* = ask for / request); to change = promijeniti / mijenjati (S0104L02, S0188L01; aspect); I'm happy = sretan sam / zadovoljan sam (S0129L02, S0245L01; *zadovoljan* = satisfied); he wanted = htio je / htio je da (S0052L01, S0237L01). S0237L01's gloss should probably be **he wanted … to**, matching S0204L01 'I wanted her to'.

## 13. Grammar for a native read (R0.16) — Kai's call

- **Same-subject *htio sam da* + present:** S0246L01 'I wanted to tell him = htio sam da mu kažem', 'I wanted to tell her the answer = htio sam da joj kažem odgovor'. Standard Croatian uses the infinitive when the subject is the same (*htio sam mu reći*); the *da* + present form reads as Serbian. Different-subject rows (*htio sam da mi kažeš*) are fine.
- **Seed 44** *Ili ako trebam poboljšati se.* The clitic *se* should go in second position: **Ili ako se trebam poboljšati.** (confidence high)
- **Seeds 114/115** *Osjećam kao da… / Ne osjećam kao da…*: 'feel as if' usually takes *osjećati se* (*Osjećam se kao da…*). Confidence medium. S0114L01 is glossed 'I sense' for *osjećam*, which may be deliberate to keep ZUT apart from 'I feel = osjećam se'. Check before changing.
- These seeds have no row yet (item 8), so fixing them costs only the seed clip if one exists (EXPLICIT GAP below).

## 14. No fix — 'untaught' artefacts (26 of 74 hits)

- *mi* / *ti* (dative clitics, 14 rows from S0025) are taught as 'we = mi' and 'you = ti' at S0018/S0013, and as 'to me = mi' at S0032L02. The spelling is already known. The real question is the dative meaning in seed 25 itself (*Hoćeš li mi pomoći*) before S0032; that is recorded here for Kai but no fix is proposed.
- *ja* (S0297L01U03) is taught as component 'I = ja' at S0009. *moju* (S0184/S0185) is the accusative of the taught *moj/moja*. *nečim* (S0250L02U05) is a case form of the taught *nešto*.
- The other 48 hits are items 9 and 10, which are real.

## 15. No fix — course conventions

- 9 'parts not in LEGO' hits are subject-pronoun components of pro-drop verbs ('I = ja' under *govorim*, 'you = ti' under *govoriš*, and so on). This teaches pro-drop and is consistent across the course. S0342L01's 'who said = tko je rekao' is a split clitic (*tko je nešto rekao*), which is correct Croatian.
- 13 components have an empty known side (*li*, *se*) and no known clip. This is a convention for particles. Item 3 touches one of them (S0025L04).
- 6 'article drift' hits ('a letter' / 'the letter' = *pismo*): Croatian has no articles. Not defects.
- 183 'LEGO known not in seed' hits are the same tense/person-literal glosses as in glg (e.g. 'I am learning' for 'I've been learning', 'to reply' kept apart from 'to answer'). The real ones among them are already items 2, 4, 5 and 12. 29 LEGOs have 7-8 syllables; this is informational only.

## Gaps

- **Seed-level clips are not in the dump.** Whether seeds 44/114/115 (and any seed touched by items 1-5) need their own clip re-rendered is not known here.
- **There was no native read.** Items 1, 3 and 5 are high confidence. Items 9, 12 and 13 are grammar judgements that R0.16 says should get a separate grammar-first reader before apply.
- **R0.5:** items 1-7 and 14 were read row by row. Items 8/8b are listed in full but not proofread sentence by sentence. Item 15's 183 not-in-seed hits were read once as a list, not basket by basket.
- **The 723 debut-less LEGOs past 300** (item 8b) are reported as found. Whether this is by design for unbuilt seeds was not confirmed.
