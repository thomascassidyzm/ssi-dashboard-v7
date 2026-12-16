# jpn_for_eng call E (#288) — shared scratch for the thin+refill plan chain
- rows889.json: the 601 template rows (key template_rows_301plus), copy ssi_copy_20261215t033000z.
- dump_[ABCD].txt: per-basket view, bands 301-400/401-500/501-600/601-668; `NEED n` = rows to add to reach 10 (median new-LEGO basket, seeds 1-300, mean 10.2, n 503) if every T row is deleted.
- tile.py: tiling checker (needs seeds.json from GET :3470/api/production/jpn_for_eng/seeds); stdin "LEGOID\ttarget"; OK/NO/SPLIT. 99.6% agreement on 8,210 live rows.
- refill.tsv: LEGOID\trole\tknown\ttarget[\tK57 note]. Done: band A through S0351L01 (open: S0332L01 +1, S0351L01 +1, S0347L04 trim to 2).
- keeps.tsv: K|W\trowid\treason; any T row not marked K = DELETE.
Nothing here is applied. No writes, no renders.
