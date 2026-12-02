# cs #973 — ita_for_eng "I can't" (Kai Q24, 2 Dec 13:27Z, audit d/db923b9c)

Split: non riesco a = tried and couldn't; non posso = circumstances stop you.

Plan (live pre-check 2 Dec, Popty basket + presentation routes; course scan on copy ssi_copy_20261202t033000z):
1. delete S0113L01U01 "I can't do it today" and S0113L01U05 "I can't think about it now" (twin non posso rows 91/92/214) — deletes-ops.json, 0 chars.
2. S0059L03U08 "I can't do it next week": target "non riesco a fare questo la settimana prossima" -> "non posso fare questo la settimana prossima"; new t1+t2 (43+43 chars); known clip kept.
3. S0113L01 intro: "The Italian for: 'I can't', when you've tried and it isn't working, as in — 'why can't I remember what you said?', is:" (161 chars). Was "…as in — 'I can't do it today', is:" clip b61b5e9b.
4. non posso: NO LEGO teaches it (posso S0010L01 "I can"; non può S0331L01 "she can't"; non possiamo S0469L02). No honest intro slot -> HELD.
Writer cap: gate.cjs (same test as #894 split.cjs waitTurn).

2 Dec, Kai's room: Kai dislikes the S0113L01 as-in line — step 3 DROPPED (intro-render-request.json is not to be sent).
Steps 1-2 go ahead under the gate. Proposed instead (awaiting Kai Y/N, not applied): non riesco a = English "I'm not able to", no explanation.
Re-say count: S0113L01 6 rows after the deletes, 186 English chars + LEGO "I'm not able to" 15 (+ the intro);
the other 44 non riesco rows course-wide (copy 2026-12-02 03:30Z) come to 1,807 English chars.

APPLIED 2 Dec 14:57Z, edit event e1387e55-6277-4370-8e9c-2c7acfbdb3a4 (undo file on Popty 2026-12-02T14-57-41-559Z-e1387e55….json):
S0113L01U01 + U05 deleted; S0059L03U08 target -> non posso…, t1 d6407fbd, t2 25fd1879 (86 chars). Read back live: readback.txt.
Listen (UNHEARD): https://watson.saysomethingin.app/k/XHJumKYCohBFcovzXUyC2E/d/46bb04c9 . Audio pass touched (c63b4205).
mi piacerebbe / vorrei intros (S0011L01, S0170L01, S0557L01, S0634L02) read 2 Dec ~15:00Z: none carries a sense explanation.
