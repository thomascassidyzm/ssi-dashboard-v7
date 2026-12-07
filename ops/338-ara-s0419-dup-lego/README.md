# cs #338·AQ — ara_for_eng S0419 duplicate LEGO (Kai chain item 2/4, 7 Dec 2026)

Kai approved (ledger L-65, #321 d/b47aea78): delete S0419L01, keep S0419L03 — both "if they want" / إِذا أَرادوا,
same clips, same intro clip 1d313b21. Pre-check (live, Popty /seed/S0419/baskets) confirmed identical rows.

Applied through the signed agent door (`/api/admin/course-edit/ara_for_eng/edit-batch`, Kai key, agent
kai-338-ara-s0419; the /api/production door does not read the Kai key, so kai_go needs this path).
Event 3c91e7c6-b5a0-442f-b808-a24690699197; undo file on Popty 2026-12-07T11-08-44-053Z-3c91e7c6-….json;
`apply-result.json` here carries the full before rows and undo_ops.

- S0419L01 deleted with its 8 phrase rows (B01-B03, U01-U05: "they wanted to …", none containing إِذا —
  0/8 full-LEGO). Their clips are NOT deleted (the door never deletes clips; they still stream).
- S0419L03 is_new false → true. #513 had set L03 not-new because L01 was its duplicate; with L01 gone it is the
  only teaching of the chunk, and canon P25 makes a not-new basket dark, so without this the learner would hear
  neither basket. No text changed, so no transliteration to check.
- Not done: no reorder (L02 "to like them" now precedes L03); إِذا and أَرادوا are both taught earlier (S0044,
  S0212), so L02's full-seed row reaches no untaught word. Learner progress rows naming S0419L01 are untouched.
