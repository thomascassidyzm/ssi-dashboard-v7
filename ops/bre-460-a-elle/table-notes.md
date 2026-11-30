
## Seed 244 and S0076L03: the side I fixed, and why

| row | Breton | French before | French after |
|---|---|---|---|
| seed 244 (seed sentence) | Desket em eus kalz dija. | J'ai déjà beaucoup appris. | J'ai déjà beaucoup appris. (unchanged) |
| S0076L03B03 (build phrase) | kalz am eus desket dija | j'ai déjà beaucoup appris | **deleted** |

The clash was one French prompt with two Breton answers: a learner who had done seed 76 would say *kalz am eus desket dija* to the seed 244 prompt and be marked wrong. I changed the S0076 side because it is cleaner and costs nothing. That row was the third build line of a LEGO (*am eus desket dija*) which keeps 2 builds and 6 uses, including its own seed sentence. Seed 244, by contrast, is a backbone seed sentence, and its French is already the plain, natural way to say it. Changing it would mean either a less natural French or a near-synonym ("j'ai déjà appris beaucoup"). A near-synonym only passes the string check; to the learner it is still the same prompt. Deleting the row also removes the course's one *am eus* / *em eus* pairing of the same sentence. Both Breton lines are correct, and 244's form matches its seed. Everything in 244 is taught by 244 itself: S0244L01 *desket em eus kalz dija* = *j'ai déjà beaucoup appris*, components desket/em eus/kalz/dija. Seed 244 now went live with its planned rebuild (Breton seed text *Desket am eus* → *Desket em eus*, as #345 planned). The live pre-check matched before the delete, and the delete carried an expect on both texts.

## Held rows

None. All 10 seeds matched the plan's baseline in the live read of 30 Nov 12:04Z, and every op was applied with drift 0 and refused 0.

## Deleted or dropped phrases

| row | seed | Breton | French | why |
|---|---|---|---|---|
| bre_for_fra:S0076L03B03 (live) | 76 | kalz am eus desket dija | j'ai déjà beaucoup appris | ZUT clash with seed 244, see above |
| S0177L02 build (planned, never written) | 177 | ne ouzon ket pelec'h e fell dezhi mont | je ne sais pas où elle veut aller | wrong Breton (*ne ouzon* for *n'ouzon*, so "ouzon" was untaught) and a ZUT twin of the use row *n'ouzon ket pelec'h e fell dezhi mont* under the same French |

## Other fixes in these seeds

- S0176L02 build *hag-eñ e c'hallo sikour*: the French "si il pourra aider" was not valid French; it is now **"s'il pourra aider"**.

## Calls to look at

- **Seed 53 is heavy:** *Elle voulait mettre sa lettre à elle dans son sac à elle.* Both possessives are *he*, and each one needs marking, because the subject *elle* does not settle whose letter or bag it is. It is grammatical, emphatic French. The only lighter options change the Breton.
- **Seed 52 (his):** *à son ami à lui*. Here too the subject *il* does not settle whose friend it is (Breton *he vignon* would be her friend), so *à lui* goes in.
- **Seeds 241 and 242** put *à lui* / *à elle* at the end after a comma (*Je ne veux pas le lui donner, à lui.*). That is how 242 was already planned, and it is the natural French dislocation.
- **Seed 176 is unchanged:** "lui demander **s'il** …" carries its own *il*. I read that as the context, because no reading of *lui* other than the *il* of the same sentence is natural. If you want *à lui* written in as well, it is a one-line edit.
- **Seed 136's sentence is unchanged** (*parce qu'elle est mon amie* shows it), but its LEGO and all of the LEGO's phrases now say *lui demander à elle*.
- **S0020L02 use row** *nous voulons savoir quel est son prénom à lui*: the checker warns that "quel" is untaught. *quelle* is taught at S0017L04, and *quel* is the same word agreeing with *prénom*. I kept the row; delete it if you count agreement as a new word.
- **Thin baskets:** these are below the build/use floor, and thin is fine per your rule. S0053L02 has 3 uses, S0076L03 2 builds, S0176L01 and L02 3 uses each, and S0177L01 and L02 2 builds each.
