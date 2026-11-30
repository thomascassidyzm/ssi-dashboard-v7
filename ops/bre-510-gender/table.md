# bre_for_fra 1-300: French cues that hide his/her — census and result (cs #513, 30 Nov)

**Result: nothing needed fixing outside the seeds #464 already did. 0 rows changed live, 0 characters, 2 LEGOs held.**

Read: the live read of 30 Nov 12:12Z, taken right after #464 finished. It is newer than last night's QA copy, and reading it cost the database nothing new. Scope: seeds 1-300, minus the #464 seeds (20, 21, 52, 53, 136, 176, 177, 241, 242, 244) and the Part B seeds (22-30).

## Counts

| | rows |
|---|---|
| rows in 1-300 (seeds, LEGOs, components, phrases) | 9105 |
| in scope | 8370 (5848 prompted; the rest are components, which are never prompted) |
| in scope, prompted, Breton marks his/her/him/her/it | 384 |
| … French already shows the gender, or has only one taught answer | 377 |
| … generic masculine "quelqu'un" (left as is) | 5 |
| … gender-ambiguous | **2** |
| fixed | **0** |
| held | **2** |
| in scope with French son / sa / ses / leur | **0** |
| in scope with French lui | 1 (S0278L01U03 *tu devais parler avec lui*; stressed *lui* is masculine) |

Outside the #464 seeds, the course has no *son/sa/ses* at all in 1-300. The *e/he* possessives (*e anv, hec'h anv, e vignon, he lizher, he sac'h*) all sit in seeds 20, 21, 52 and 53, which #464 fixed. The gap #464 reported is in its **regenerated plan** for seeds 22-30, which is not live: S0024L02 *je vais pouvoir me souvenir de son prénom*. See Part B.

## Held (2): bare relative LEGOs

| seed | row id | French (unchanged) | Breton | why held |
|---|---|---|---|---|
| 230 | S0230L03 | qui veut | a fell dezhañ | The LEGO prompt alone has no antecedent. *a fell dezhi* and *he deus* have been taught since seeds 17 and 147, so the bare prompt has two answers. Every phrase under the LEGO names its antecedent (*homme, quelqu'un, femme*), and so does the seed. No taught word marks a bare relative without changing the Breton: *à lui* does not attach to *qui*, and *lui qui veut* would want *eñ* in the Breton. **My call: leave it.** The unmarked relative is masculine by default in both languages. If you want it marked, the clean fix is to grow the LEGO to take in its antecedent. That is a re-tiling of the seed and goes beyond a text edit: 230 → *un jeune homme qui veut* = *un den yaouank a fell dezhañ*, and 235 → *quelqu'un qui a dit* = *unan bennak en deus lavaret*, both contiguous in the Breton. |
| 235 | S0235L01 | qui a dit | en deus lavaret | The LEGO prompt alone has no antecedent. *a fell dezhi* and *he deus* have been taught since seeds 17 and 147, so the bare prompt has two answers. Every phrase under the LEGO names its antecedent (*homme, quelqu'un, femme*), and so does the seed. No taught word marks a bare relative without changing the Breton: *à lui* does not attach to *qui*, and *lui qui veut* would want *eñ* in the Breton. **My call: leave it.** The unmarked relative is masculine by default in both languages. If you want it marked, the clean fix is to grow the LEGO to take in its antecedent. That is a re-tiling of the seed and goes beyond a text edit: 230 → *un jeune homme qui veut* = *un den yaouank a fell dezhañ*, and 235 → *quelqu'un qui a dit* = *unan bennak en deus lavaret*, both contiguous in the Breton. |

## Left as is: generic masculine (5)

| row id | French | Breton |
|---|---|---|
| S0230L03B02 | quelqu'un qui veut aider | unan bennak a fell dezhañ sikour |
| S0230L03U04 | je connais quelqu'un qui veut t'aider | anavezout a ran unan bennak a fell dezhañ sikour ac'hanout |
| S0230L03U06 | j'ai besoin de quelqu'un qui veut travailler dur | ezhomm am eus unan bennak a fell dezhañ labourat kalet |
| S0235L01B01 | quelqu'un qui a dit | unan bennak en deus lavaret |
| S0235L01U02 | je connais quelqu'un qui a dit ça | anavezout a ran unan bennak en deus lavaret an dra-se |

*quelqu'un* is grammatically masculine in French, and *unan bennak* takes *en deus / dezhañ* in Breton. Seed 236 marks its feminine itself (*quelqu'un qui a dit qu'elle…* → *he deus*), so these rows have one answer.

## Clear, by reason (no change)

| reason | rows | examples |
|---|---|---|
| the French already shows the gender (il/elle/à lui/à elle/homme/femme…) | 269 | S0016 *Il veut revenir avec tout le monde plus tard.*; S0016L01 *il veut*; S0016L01B01 *il veut parler* |
| "y" = ennañ (it); enni is taught nowhere in 1-300 | 25 | S0037 *J'ai commencé à y réfléchir soigneusement le mois dernier.*; S0037L02 *à y réfléchir*; S0037L02B01 *j'ai commencé à y réfléchir* |
| French l' = neuter "it" (a thing, not a person); anezhi is taught nowhere in 1-300, so l' has one answer | 30 | S0143 *C'est la même chose dont nous parlions tout à l'heure.*; S0143L02B02 *l'histoire dont nous parlions*; S0143L02U01 *c'est la même chose dont nous parlions tout à l'heure* |
| "dont" → anezhañ refers back to a thing (ar pezh / an istor); not a his/her prompt | 6 | S0143L02 *dont nous parlions*; S0143L02B01 *ce dont nous parlions*; S0143L02B03 *la chose dont nous parlions* |
| French "le" is masculine/neuter = anezhañ | 35 | S0146 *Rien ne semble marcher depuis qu'on a essayé de le réparer.*; S0146L04 *de le réparer*; S0146L04B01 *essayer de le réparer* |
| "avec lui"/"avec qui" = gantañ; ganti is taught nowhere in 1-300, so one answer | 12 | S0262 *C'est qui cet homme avec qui tu parlais hier ?*; S0262L02 *avec qui tu parlais*; S0262L02B01 *cet homme avec qui tu parlais* |

*anezhi, enni* and *ganti* are taught nowhere in 1-300 (checked over every seed, LEGO and phrase), so French *l'*, *y* and *avec qui* each have one Breton answer the learner can reach.

## Noticed, out of this job's scope (not changed)

- Components S0222L02 and S0230L03 gloss *fell dezhañ* as **"lui plaît"**. *fell* is "want" here, but components are never prompted.
- S0153L01 LEGO *je ne l'aurais pas dit* = *n'em bije ket lavaret* has no *anezhañ*, while its seed sentence and builds do.

Tool: ops/bre-510-gender/classify.cjs on branch cs/513 (offline; it reads a saved live read).
