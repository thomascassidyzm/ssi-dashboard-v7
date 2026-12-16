# jpn_for_eng call B (Kai yes 16 Dec 12:04Z), job #283·AY — prepared, NOT applied

- edits.json: [lego_id, old known, old target, new known, new target, roman, components] for the
  re-cuts S0053L01 入れたかった / S0055L01 よく眠れなかった / S0299L01 払いたい (each already the shortest
  honest cut), 40 reworded rows [phrase_id, expected old target, new known, new target, roman], and
  seeds 61 (ゆっくり、もう一度言って) and 262 ("who were you talking to yesterday?").
- render-dry-run.json: 111 clip texts; 80 priced (1,284 Cartesia chars would render, 3 already in
  the library), 13 EXISTS_IN_LANGUAGE (only clips in other courses' Azure voices, so linking them
  needs a voice decision), 18 never priced (BULK_DRY_RUN_ON_LIVE refusal).
- Order to apply: render the clips first, then one signed edit batch (≤25 rows) that sets the text
  and the audio ids together, then the presentation intros ("The Japanese for: '<known>', is:").
- Held: S0002L01/S0241L01/S0300L01. Deleting them (dry run) turns やる/渡す/見られる into ghost
  tiles in 36 downstream phrases. S0062L01: the plan's 手伝えるか分からない overlaps S0062L02
  同時に手伝える. S0069L01: the plan names no target form. S0255L01: untouched, so S0345L01 stays
  coherent.
