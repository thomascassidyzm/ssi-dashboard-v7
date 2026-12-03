fra_for_eng card 8 (cs #311·AO, Kai YES 3 Dec 10:20Z + "adding back variety where possible is good, instead of just deleting"):
practice rows whose English says "again" and whose French bolts on a bare *encore* (taught only as yet/still/more).

- change-list.json — every such row read live from GET /api/production/fra_for_eng/seeds on 3 Dec (56 live; card said 53).
  Rows with *encore une fois* (S0061, the taught "once again" LEGO S0061L02) and S0490 (*plus jamais*) are not in it.
  action: drop (trim stands alone) | reword (trim would twin a sibling → new sentence from taught words; most use the
  taught "once again = encore une fois") | known-only (S0660L01B04: the French already means "still", English cue fixed).
  0 deletions. Every added word was checked taught at or before the row's seed (LEGO ids in the job report).
- undo-*.json — the undo returned by each edit-batch apply; POST it back to edit-batch with "apply": true to revert.
- renders.jsonl — the /api/audio/render answers (render.py, resumable). link-apply.json + undo-4-links.json: known clips linked (ev 96896d00).
- readback.json — live read-back after apply: 56/56 as planned, 0 silent slots course-wide. Listening page d/34323c0f (UNHEARD).
Nothing here regenerates; re-read live before reusing.
