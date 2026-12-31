# Thai Pod 1: where each line's sentences join

Thai has no full stops, so the tools read a Thai line as one sentence. These files write the sentences down, before the new wording is saved.

- `joins.json`: the file the tools read (tools/pods/sentence-joins.cjs). It names all 142 lines once: 82 split, 60 whole. The tools refuse a file that misses a line or whose text no longer matches. It is copied into the run's evidence folder before the cut.
- `joins-74.json`: the record of today's joins: old and new text, old clip ids in both languages. Keep with the undo files.
- `JOINS-74.md`, `READ-23.md`: the same to read, and the separate reader's answer on the 23 corrected lines.
- `expect.cjs`: how the expected whole-line lists were worked out, from saved files only. Its paths are the working folder's.
- `FIVE-STEPS.md`: the steps for Swedish, Turkish, Danish, Polish and Thai, as of 31 December.
- `timings-narin.json`, `timings-chakrit.json`: 24 saved Thai clips with their timings, read from the nightly copy of 31 December by tools/audio/clip-span-audit.cjs. They show Cartesia times Thai letter by letter.
