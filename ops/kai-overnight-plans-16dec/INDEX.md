# Kai overnight fix plans, 16 Dec: index

**Five read-only plans, all from the nightly copy.** Nothing was applied: 0 TTS chars and 0 live writes. Each plan asks one question, "apply the listed items as written, Y/N?", and then lists Kai calls separately. Chars are counted, never rendered.

**No course was stopped early.** All five ran to a full plan.

| course | plan | rows (apply as written) | chars, apply as written | biggest Kai call |
|---|---|---|---|---|
| glg_for_eng (#880) | [plan](https://watson.saysomethingin.app/k/6mQeXBPSBUYwPaT8yYE6zl/d/4de15f7e) | ~74 rows ≤300 + 329 build-time | ~8,000 Cartesia | see plan |
| hrv_for_eng (#884) | [plan](https://watson.saysomethingin.app/k/hM1B-mTxGUVX_VQIjoLSne/d/9acd2d56) | ~135 rows ≤300 + build-time | ~13,840 Cartesia, 0 other | see plan |
| ara_lb_for_eng (#886) | [plan](https://watson.saysomethingin.app/k/m6j2emESAibHnuzdScTyIX/d/1185eb24) | ~380 rows changed/deleted + 46 seed rows added | ~4,600 Azure + ≤2,050 Cartesia | 307 padded build rows |
| deu_for_zho (#888) | [plan](https://watson.saysomethingin.app/k/Sf1RIae2JfPDL5vu9IOMZW/d/9b1a4c9b) | ~290 deleted + ~16 fixed + 7 flags + 64 seed rows added | ~340 Azure, 0 Cartesia | A: regenerate 58 thinned LEGOs ≈ 16,000 Azure |
| jpn_for_eng (#889) | [plan](https://watson.saysomethingin.app/k/5-p14gWp4Y28SQAMYKjllB/d/3575f943) | ~76 deleted + ~70 edited + 2 flags + 17 seed rows added | ~1,160 Cartesia, 0 other | A: 20 particle LEGOs ≤ 9,956 Cartesia; E: 601 template rows in seeds 301+ (0 if deleted) |

**Totals if every plan's main question is answered yes:**
- ≈ 23,000 Cartesia.
- ≈ 4,940 Azure.
- 0 other providers.
- Kai calls are extra.

**Pattern seen across courses: generator template padding.**

| course | rows | where | pattern |
|---|---|---|---|
| ara_lb | 307 | build rows | a stray word |
| deu_for_zho | 276 | seeds 111-174 | "‹LEGO› ist sehr wichtig…" |
| jpn | 601 | seeds 301-654 | "‹LEGO› + かもしれない / とは思わなかった / のことを聞いた…" |
