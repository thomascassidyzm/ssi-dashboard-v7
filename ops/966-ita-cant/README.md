# cs #973 — ita_for_eng "I can't" (Kai Q24, 2 Dec 13:27Z, audit d/db923b9c)

Split: non riesco a = tried and couldn't; non posso = circumstances stop you.

Plan (live pre-check 2 Dec, Popty basket + presentation routes; course scan on copy ssi_copy_20261202t033000z):
1. delete S0113L01U01 "I can't do it today" and S0113L01U05 "I can't think about it now" (twin non posso rows 91/92/214) — deletes-ops.json, 0 chars.
2. S0059L03U08 "I can't do it next week": target "non riesco a fare questo la settimana prossima" -> "non posso fare questo la settimana prossima"; new t1+t2 (43+43 chars); known clip kept.
3. S0113L01 intro: "The Italian for: 'I can't', when you've tried and it isn't working, as in — 'why can't I remember what you said?', is:" (161 chars). Was "…as in — 'I can't do it today', is:" clip b61b5e9b.
4. non posso: NO LEGO teaches it (posso S0010L01 "I can"; non può S0331L01 "she can't"; non possiamo S0469L02). No honest intro slot -> HELD.
Writer cap: gate.cjs (same test as #894 split.cjs waitTurn).
