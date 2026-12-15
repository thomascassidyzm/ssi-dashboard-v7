# glg_for_eng — fix plan (cs #880·AX, for Kai's review Wed 16 Dec)

**Read-only plan. Nothing applied, rendered or written.** Data: nightly copy `ssi_copy_20261215t033000z`, built 2026-12-15T04:11:54Z, read with the committed `ops/paid-cleanup-scan-447/copy-read.cjs dump` (copy-only, refuses live). Families from the committed offline detectors `ops/paid-cleanup-scan-447/detect.cjs` and the LEGO-check detectors (`services/course-builder/lib/rules/detectors.cjs`), run unchanged over the dump file. Edits made on live after the copy time are not seen here.

**Course shape:** 657 seeds (LEGOs through S0668), 1,273 LEGOs, 14,530 rows. Audio exists for seeds 1-300 only (every row past 300 has no clips: 7,483 rows), so changes past 300 cost **0 chars, build-time**.

**Chars:** Cartesia, counted, never rendered or dry-run. Changed known = len(known) where a known clip exists; changed target = len(target) × voices present; new row = known + 2×target.

**Kai's one call: apply items 1-7 as written, Y/N?** Item 8 needs a per-pair ruling; items 9-10 are no-fix (scanner artefacts), listed so they are not raised again.

## Summary

| # | item | fixes | rows | Cartesia chars |
|---|---|---|---|---|
| 1 | S0293 'where he's going to meet me' = *onde me vai quedar* is wrong Galician | 1 LEGO + seed | 11 + seed | 740 (+ seed clip) |
| 2 | S0076L03 'still' = *xa* (xa means already; ZUT clash with S0244 already = xa) | 1 | 1 | 7 |
| 3 | S0122L01 'itself' = *sentirse* (gloss lost its verb) | 1 | 2 | ~39 |
| 4 | Components that are not parts of their LEGO | 3 LEGOs | 4 deletes | 0 |
| 5 | S0283L02 'your friends' = *os teus amigos* not in seed (*dos teus amigos*) | 1 | Kai picks cut | ≤ ~200 |
| 6 | Seed sentence never played as a row, seeds 1-300 | 54 | 54 new rows | 6,978 |
| 7 | Missing known clip S0108L01U03 | 1 | 1 | 50 |
| 7b | Past 300: 309 seeds unplayed, 17 ?-mismatches, 3 duplicate debuts | 329 | 329 | 0, build-time |
| 8 | Thesaurus English glosses vs the seed's English — Kai's pair call | 11 | ~100 | 0 until ruled |
| 9 | 'Untaught' target words (93 hits) — scanner artefact | 0 | 0 | 0 |
| 10 | Other 'not in seed' known hits (~80) and clitic 'parts' (13) — course convention | 0 | 0 | 0 |
| | **total (1-7)** | | **~74 rows + 329 build-time** | **≈ 8,000 (Cartesia), 0 other providers** |

## 1. S0293L01 — *onde me vai quedar* (real target error)

Galician *quedar* = 'arrange to meet' takes *con* + person: *quedar comigo*. *me vai quedar* reads as 'it will stay/suit me' (as in *como me vai quedar?*). The LEGO S0018L02 already teaches 'to meet = quedar'; *comigo* is taught from S0015L03. Fix: target → **onde vai quedar comigo**; component 'meet me = me quedar' → **'meet me = quedar comigo'**; seed target → *Teño que descubrir onde vai quedar comigo.* Canon R0.1: only taught material, no new case. Source to cite at apply: Dicionario da RAG, *quedar* (sense 'concertar un encontro'). Native/RAG read recommended before apply (confidence: high on the error, medium that *vai quedar comigo* is the most natural word order vs *onde vai quedar comigo* / *onde quedará comigo*).

| row | current | proposed |
|---|---|---|
| lego_debut | where he's going to meet me = onde me vai quedar | where he's going to meet me = **onde vai quedar comigo** |
| component | meet me = me quedar | meet me = **quedar comigo** |
| build | where he's going to meet me = onde me vai quedar | where he's going to meet me = **onde vai quedar comigo** |
| build | I have to find out where he's going to meet me = teño que descubrir onde me vai quedar | I have to find out where he's going to meet me = **teño que descubrir onde vai quedar comigo** |
| build | i'd like to know where he's going to meet me = gustaríame saber onde me vai quedar | i'd like to know where he's going to meet me = **gustaríame saber onde vai quedar comigo** |
| build | i'm not sure where he's going to meet me = non estou seguro de onde me vai quedar | i'm not sure where he's going to meet me = **non estou seguro de onde vai quedar comigo** |
| use | i'm trying to remember where he's going to meet me = estou tentando lembrar onde me vai quedar | i'm trying to remember where he's going to meet me = **estou tentando lembrar onde vai quedar comigo** |
| use | I want to know where he's going to meet me = quero saber onde me vai quedar | I want to know where he's going to meet me = **quero saber onde vai quedar comigo** |
| use | could you tell me where he's going to meet me = poderías dicirme onde me vai quedar | could you tell me where he's going to meet me = **poderías dicirme onde vai quedar comigo** |
| use | I don't know where he's going to meet me = non sei onde me vai quedar | I don't know where he's going to meet me = **non sei onde vai quedar comigo** |
| use | i'm surprised at where he's going to meet me = estou sorprendido de onde me vai quedar | i'm surprised at where he's going to meet me = **estou sorprendido de onde vai quedar comigo** |

11 rows ≤300 with both target voices: 740 chars; plus the seed clip if seeds carry their own (not in the dump — EXPLICIT GAP).

## 2. S0076L03 'still' = *xa*

*xa* = already (*aínda* = still). Every build/use row under it already says 'already' in English; only the debut says 'still'. S0244L01 then debuts 'already = xa' as new. Fix: debut known → **already** (7 chars). Knock-on, Kai's call: S0244L01 becomes a second debut of the same pair (canon: decide is_new; P25 forbids flipping not-new→new, this is the other direction).

## 3. S0122L01 'itself' = *sentirse*

3 rows; the debut lost its verb. Course convention for reflexives is 'feel ourselves = sentirnos', 'relax myself = relaxarme', so: debut known → **feel itself**; build 'it's starting to feel itself easier' → **it's starting to feel easier** (the seed's own English). ~39 chars (known only).

## 4. Component rows not in their LEGO (delete, 0 chars)

| LEGO | component row | why |
|---|---|---|
| S0204L03 arrangements = preparativos | of the = dos | *dos* is not part of *preparativos* |
| S0225L01 he would give you = daríache | answer = resposta | not part of the LEGO |
| S0244L01 already = xa | I learned = aprendín; a lot = moito | not parts of *xa*; both already taught (S0076L02, S0089L02) |

## 5. S0283L02 'your friends' = *os teus amigos*, seed has *dos teus amigos*

Seed: *Cales dos teus amigos falan galego?* — LEGOs which=cales + your friends=os teus amigos do not add up (de+os=dos). Options for Kai: (a) L01 → **which of = cales de** and note the contraction in presentation; (b) new LEGO **of your friends = dos teus amigos** in this seed only, L02 kept elsewhere. Rows ≤300 with clips; chars depend on option (≤ ~200).

## 6. Seed never played as a row, seeds 1-300 (54)

Fix: add the seed sentence as the last build row of its last new LEGO (known + 2×target). 6,978 chars.

| seed | known = target |
|---|---|
| 15 | And I want you to speak Galician with me tomorrow. = E quero que fales galego comigo mañá. |
| 19 | But I don't want to stop talking. = Pero non quero deixar de falar. |
| 21 | Why are you learning her name? = Por que estás aprendendo o seu nome? |
| 22 | Because I want to meet people who speak Galician. = Porque quero coñecer xente que fala galego. |
| 23 | I'm going to start talking more soon. = Vou comezar a falar máis pronto. |
| 25 | Are you going to help me before I have to go? = Vas axudarme antes de que teña que ir? |
| 26 | I like feeling as if I'm nearly ready to go. = Gústame sentir como se case estivese listo para ir. |
| 27 | I don't like taking too much time to answer. = Non me gusta tardar demasiado en responder. |
| 32 | Did you want to show me something? = Quixeches amosarme algo? |
| 35 | She doesn't want to read anything this afternoon. = Ela non quere ler nada esta tarde. |
| 38 | I've been learning for about a week. = Levo aprendendo desde hai unha semana. |
| 43 | I wasn't thinking about how to answer. = Non estaba pensando en como responder. |
| 47 | Because I think that it's a good thing to make mistakes. = Porque penso que é bo cometer erros. |
| 49 | It's like this, if you know what I mean. = É así, se sabes o que quero dicir. |
| 56 | So I can remember how to say a few words. = Así que podo lembrar como dicir algunhas palabras. |
| 61 | Could you say that again a little more slowly? = Poderías dicir iso outra vez máis amodo? |
| 72 | I think that you're doing very well. = Penso que o estás facendo moi ben. |
| 73 | Thank you very much, but I've got more to learn. = Moitas grazas, pero teño máis que aprender. |
| 76 | I'm very happy with how much I've learnt already. = Estou moi contento con canto aprendín xa. |
| 82 | I'm not going to wait for you. Why not? = Non che vou esperar. Por que non? |
| 85 | I don't know those people. = Non coñezo esa xente. |
| 92 | I'd like to keep on doing this for a while. = Gustaríame seguir facendo isto por un tempo. |
| 97 | Yes I'm ready to go as soon as you want. = Si, estou listo para ir en canto queiras. |
| 106 | We don't need to feel happy, we just need to work hard. = Non necesitamos sentirnos felices, só necesitamos traballar duro. |
| 110 | We're friends, and after we finish I'd like to relax. = Somos amigos, e despois de rematar gustaríame relaxarme. |
| 111 | When we learn something new it changes our brain. = Cando aprendemos algo novo cambia o noso cerebro. |
| 112 | That was very interesting, and I wasn't expecting it. = Iso foi moi interesante, e non o esperaba. |
| 117 | I'm definitely doing better than I was last time we talked to each other. = Seguramente o estou facendo mellor que a última vez que falamos un co outro. |
| 120 | It's interesting that you like to go by bus. = É interesante que che guste ir en autobús. |
| 122 | It's starting to feel easier and I'm excited about how it's going. = Está comezando a sentirse máis doado e estou animado con como vai. |
| 128 | You're like someone I used to know. = Es coma alguén que coñecía. |
| 134 | It's not a problem when you work at something difficult with them. = Non é un problema cando traballas nalgo difícil con eles. |
| 153 | I wouldn't have said it in exactly the same way. = Non o tería dito exactamente da mesma maneira. |
| 172 | Yes that would be very helpful. = Si, iso sería moi útil. |
| 184 | Yes I saw them in the office a while ago. = Si, vinas na oficina hai un pouco. |
| 186 | Do you want to talk about something different next week? = Queres falar de algo diferente a semana que vén? |
| 191 | No I don't mind at all. = Non, non me importa en absoluto. |
| 195 | I'm trying to find the money I left on the table. = Estou tentando atopar os cartos que deixei na mesa. |
| 200 | They say they want to make sure that we finish everything in time. = Din que queren asegurarse de que rematemos todo a tempo. |
| 206 | I enjoy the chance to practise speaking with you. = Gústame a oportunidade de practicar falar contigo. |
| 210 | They think that we need to discuss the problem. = Pensan que necesitamos discutir o problema. |
| 211 | They told us that they didn't want to explain. = Dixéronnos que non querían explicar. |
| 219 | It was nice to relax for a while. = Foi agradable relaxarme por un tempo. |
| 248 | I thought the film was complete rubbish and I want my money back. = Pensei que a película era un completo lixo e quero que me devolvan os cartos. |
| 251 | I don't want to find out until after we finish. = Non quero descubrilo ata despois de que rematemos. |
| 261 | I think it might be something important. = Penso que podería ser algo importante. |
| 262 | Who was that man you were talking to yesterday? = Quen era ese home co que estabas falando onte? |
| 270 | Because I'm worried that I'm going to be late. = Porque estou preocupado de que vou chegar tarde. |
| 272 | Yes that sounds like a great idea. = Si, iso soa a unha idea xenial. |
| 273 | No unfortunately I've got too much work. = Non, desgraciadamente teño demasiado traballo. |
| 276 | No I can stay here for a little longer. = Non, podo quedar aquí un pouco máis. |
| 279 | Yes because there wasn't much time left. = Si, porque non quedaba moito tempo. |
| 280 | No I only had to do the most important job. = Non, só tiven que facer o traballo máis importante. |
| 284 | Do you know my sister's friend? = Coñeces a amiga da miña irmá? |

## 7. S0108L01U03 missing known clip — re-render known (50 chars)

## 7b. Past seed 300 (0 chars, fix in text before the audio build)

- 309 seeds 301-668 never played as a row — same fix as item 6.
- Duplicate debuts (second debut → not new, or differentiate): S0395L01 'to turn left' = xirar á esquerda (first S0359L02); S0542L02 'angry' = enfadado (first S0354L01); S0624L01 'please' = por favor (first S0414L04)
- Question-mark mismatches (add the missing ? to the side without it):

| row | known | target |
|---|---|---|
| S0318L01U04 | do you know why I don't think she could come? | sabes por que non penso que ela puidese vir |
| S0378L02U02 | do you have enough money for holidays this year | tes cartos suficientes para as vacacións este ano? |
| S0378L02U08 | why can't I use your car for holidays | por que non podo usar o teu coche para as vacacións? |
| S0428L02U02 | did he want to go out on Tuesday at night | quería el saír o martes á noite? |
| S0434L01B01 | could they travel | poderían viaxar? |
| S0434L01B02 | could they open the door | poderían abrir a porta? |
| S0434L01U01 | could they sell the company this year | poderían vender a empresa este ano? |
| S0434L01U02 | why couldn't they go out on Friday night | por que non poderían saír o venres á noite? |
| S0434L01U05 | could they afford the car that he wanted | poderían permitirse o coche que quería? |
| S0434L01U07 | could they add valuable ideas | poderían engadir ideas valiosas? |
| S0438L03U03 | did you ask what he should do | preguntaches o que el debería facer? |
| S0477L03U04 | at the beginning of the holidays would you like to travel | a principios das vacacións gustaríache viaxar? |
| S0502L01U02 | who said that she almost got lost? | quen dixo que case se perdeu |
| S0502L02B03 | where did she turn left? | onde xirou á esquerda |
| S0502L02B04 | did she turn left at the next corner? | xirou á esquerda na seguinte esquina |
| S0502L02U04 | who said that she turned left? | quen dixo que xirou á esquerda |
| S0585L02U03 | can you all see the children out of my bedroom window? | podedes ver os nenos pola fiestra do meu cuarto |

## 8. Thesaurus glosses — Kai's pair call (no change proposed until ruled)

Each LEGO is glossed with an English word that is not the seed's, usually because the seed's word is already taken by another LEGO (ZUT). Ruling already made: same English for two target words is decided per pair (merge / differentiate / keep+context), never invented by default.

| LEGO | gloss | seed says | seed's word already = |
|---|---|---|---|
| S0067L01 parar | to halt | stop | to stop = deixar (S0019L02). Note: its own build row says 'why do you want to stop = por que queres parar' — a ZUT clash inside the LEGO |
| S0083L03 sobre | regarding | about | about = por (S0046L02) |
| S0085L01 / S0284L01 coñezo/coñeces | I'm / you're familiar with | know | I know = sei (S0059L01) — saber/coñecer pair |
| S0091L01 suficientemente | sufficiently | enough | enough = suficientes (S0058L03) |
| S0106L02 felices | cheerful | happy | happy = contento (S0076L01) |
| S0111L02 novo | fresh | new | new = novas (S0109L02) — rows read 'something fresh' |
| S0123L01 boa | fine | good | good = bo (S0047L02) — rows all say 'good' |
| S0129L01 tan | really | so | so = así (S0049L01) |
| S0181L01 levar | to carry | take | to take = tomar (S0065L02) |
| S0232L01 vella | elderly | old | old = vello (S0231L01) |
| S0246L01 ocupada | occupied | busy | busy = ocupado (S0192L01) |
| S0277L01 reunión | appointment | meeting | meeting = quedando (S0209L01) |

## 9. No fix — 'untaught' target words (93 hits)

Every flagged word (enviar, chamar, arranxar, eu, relaxar, amosar, dixeron, tería, buscar, preguntar, axudar, dar) is taught as a component row before first use (e.g. arranxar S0146L03, chamar S0294L02, enviar S0357L02). The detector does not count components. 0 real.

## 10. No fix — course conventions

- ~80 'LEGO known not in seed' hits are tense/person-literal glosses the course uses throughout (Galician preterite for English present perfect: 'I learned = aprendín' in 'I've learnt'; subjunctive 'she helped = axudase'; reflexive 'manage myself = apañarme'). Consistent, so not defects under R0.16's standard.
- 13 of 18 'parts add up' hits are clitic/enclitic morphology (*arranxalo* ← arranxar, *gústame* ← gusta + me): correct Galician.
- S0001 'yes I want = eu quero' (5 rows): 'yes' keeps ZUT apart from 'I want = quero'. Left as is.
- 32 LEGOs at 7-8 syllables: informational only.

## Gaps

- Seed-level clips are not in the dump, so whether seed 293's own audio needs re-rendering is not known here.
- Items 1 and 5 are grammar judgements made without a native read; canon R0.16 asks for a separate grammar-first reader before apply.
- R0.5: items 1-7 and 9 were read row by row; items 6/7b are listed in full; item 10's ~80 rows were read once as a list, not each basket.
