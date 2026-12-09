# ara_eg_for_eng fix plan d/39e905a4 — apply (cs #967·AR, plan #518·AQ)

Built by `tools/course-optimization/ara-eg-fix-518.cjs` from the plan markdown and the 7 Dec 03:40Z copy dump
(`ssi_copy_20261207t033000z`). The plan names rows by text; every row is matched to the copy by (known, target).

- `A.changeset.jsonl` — deletes, known/target updates, LEGO re-glosses, 2 seed knowns, and GUARD no-change updates
  (one per basket LEGO / seed that phase B inserts into). Guards go first.
- `inserts.json` — the 48 planned inserts (33 F1 BUILDs, 15 F7 seed USE rows).
- `B.changeset.jsonl` — built after A has run (`… b …`): inserts only where the guard applied.
- `held-a.json`, `held-b.json` — every plan row not turned into an op, with the reason.
- `*.applied.jsonl` — the applier's ledgers (applied / already / drift / refused, undo files per batch).
