# ops/bre-510-gender — cs #513 (30 Nov): bre_for_fra 1-300 his/her census + seeds 22-30 trace (read-only)

| file | what | regenerates? |
|---|---|---|
| `classify.cjs` | classifies every 1-300 row whose Breton marks his/her/it; input = a saved GET :3470/api/production/bre_for_fra/seeds read | yes: `node classify.cjs <live.json>` |
| `census.json` | its output on the 30 Nov 12:12Z live read (#464's post read) | yes |
| `table.md` | the published table (Part A): https://watson-1.tail4968cb.ts.net:10000/d/f6b7a301 | from census.json |
| `partb-diff.cjs` / `partb-diff.out.txt` | seeds 22-30 live vs plan at apply (221667271) and at HEAD | yes |

Part B doc: https://watson-1.tail4968cb.ts.net:10000/d/4750064c — no live edit after the 25 Nov apply; the 20 plan-only phrases came from #464 un-holding seeds 20/21.
Nothing was written live by this job (0 rows, 0 chars).
