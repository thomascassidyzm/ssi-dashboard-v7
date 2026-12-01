fra_for_eng move rule (cs #221, Kai 1 Dec 2026): bouger = plain "move", déménager = "move house",
adding "house" ONLY where the phrase's own context does not already make relocation clear (Kai 13:12Z).

- change-list.json — every row whose French has bouger/déménager or whose English has move/moves/moved/moving,
  read live from GET /api/production/fra_for_eng/seeds on 1 Dec. action = change | keep (with reason) | hold.
- undo-*.json — the undo returned by each edit-batch apply; POST it back to edit-batch with "apply": true to revert.
- renders.jsonl — the /api/audio/render answers for the new English cues.
Nothing here regenerates; re-read live before reusing.
