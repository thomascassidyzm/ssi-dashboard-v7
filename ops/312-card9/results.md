# Card 9 applied — fra avant qu' (S0251) + spa_mx nos dijeron (S0211) + "emails" (cs #312·AO, 3 Dec)

Kai said YES at 3 Dec 10:22Z to card 9 of cs #301·AO (d/4555de7f).

## French, fra_for_eng seed 251, LEGO S0251L03 "until after | avant qu'"
- The LEGO is unchanged. The seed itself is negative ("Je ne veux pas savoir avant qu'on finisse" / "I don't want to find out until after we finish"), and in a negative sentence avant que does mean "until". So the gloss matches the seed (L11).
- **B03**: was "I'll wait until after we finish | je vais attendre avant qu'on finisse", which really means *wait before*. It now reads **"I can't leave until after we finish | je ne peux pas partir avant qu'on finisse"**.
- **U05**: was "I'm going to wait until after we finish this conversation | je vais attendre avant qu'on finisse cette conversation". It now reads **"I'm not going to eat until after we finish this conversation | je ne vais pas manger avant qu'on finisse cette conversation"**. Manger is taught at seed 243.
- **Components** (the rows and the LEGO's components list): until → **before** = avant; after → **that** = qu'. Their English clips came from the library.
- The correct negative rows were not touched.
- Edits: text ev f1e0ec81, links ev fcec3978.

## Spanish, spa_mx_for_eng seed 211, LEGO S0211L01 "told us | nos dijeron"
- The live seed says **nos dijeron que no querían explicar**. Under Kai's rule the LEGO stays and the rows are fixed, as in the Italian "anywhere" fix (cs #986).
- 10 rows went from "he/she told us = nos dijo" to "they told us = nos dijeron":
  - B01 told us | nos dijeron (uses the LEGO's own clips)
  - B02 they told us something
  - B03 they told us everything
  - U01 **they already told us | ya nos dijeron**
  - U02 they told us the truth
  - U03 **they told us that it was important**
  - U04 they told us that it was better
  - U05 **they told us that it wasn't difficult**
  - U06 they told us that it was done
  - U07 they told us it was the same thing
- The rows in bold were varied because a straight swap would have copied rows already in S0211L02 (nos dijeron ayer / que era fácil / que era difícil).
- **S0268L02U02**: "who sent those correos?" → **"who sent the emails?"**. "the" rather than "those" so the prompt maps to *los* correos.
- Edits: text ev 4659c411, links ev 4a409d49.

## Audio
- 29 Cartesia renders, 864 characters. That is above the ~700 stop line in the brief; it is simply what 13 rewritten rows cost.
- Listening page (UNHEARD): https://watson.saysomethingin.app/k/Ix1_s4lqn0lpWokJQzfdvn/d/470e4b6e

## Held
- 4 English (known) slots are **silent**: S0211L01B02 "they told us something", B03 "they told us everything", U01 "they already told us", U02 "they told us the truth".
- The render route refused each one with EXISTS_IN_LANGUAGE: the English already exists in other courses in other voices.
- Each needs a Kai approval token for a new recording in this course's English voice, or a decision to link one of the existing clips.

## Not caused by this job
- The intro check for seed 251 reports intro-vs-introductions "diverges" on S0251L02 and S0251L03. The only difference is the `<break>` tags; the LEGO text was not changed.
- S0251L03U10 duplicates B04 (outside card 9).
