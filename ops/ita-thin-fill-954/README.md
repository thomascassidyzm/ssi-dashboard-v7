# ops/ita-thin-fill-954 — Italian thin-basket fill APPLY (cs #954·AR re-run as #966·AR chain; plan #480·AQ d/f65a6962)

Shared scratch for the three-link chain (ita_for_eng → ita_for_jpn → ita_for_zho), TEXT ONLY, no audio.
Kai YES 8 Dec 16:11Z; Tom YES 8 Dec 10:30Z + 16:15Z.

| file | what |
|---|---|
| `night-apply.sh <course>` | the quiet-hours run: live read (Popty GET /api/production/<course>/seeds) → build changeset (holds drifted baskets) → `--check` → `--dry-run` → apply → second live read → readback |
| `<course>.changeset.jsonl` | built at apply time against the live read; `.applied.jsonl` is the applier's ledger |
| `<course>.held.json` | rows held by the pre-check (basket/LEGO/seed changed since the 7 Dec copy, target already live) |
| `<course>.readback.json` | what of the changeset is true live after the apply |
| `held.md` | the held list per course (appended by each link; link 3 publishes the combined one) |

Inputs stay in `~/ssi-evidence/italian-thin-fill-480/` (fill.json, copy dumps). Live reads go to `~/ssi-evidence/italian-thin-fill-954/`.
Converter: `tools/course-optimization/ita-thin-fill-954.cjs` (files only, never the DB).
