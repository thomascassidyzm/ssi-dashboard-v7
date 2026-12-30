# cs #963 roll-out working files

Hand-written splits (splits/), turns whose two sides differ (dropped/), long-sentence cuts for scenes 11+ (cut11/, late/) and the scripts that check them. The app reads ../small-pieces, not this folder. The scripts were run from a scratch folder that also held the pod scripts (all/).

late/spa_for_eng.json leaves out 18 turns on purpose (30 Dec 2026, cs #149 / #528): their English is in a retired voice and waits for a new recording, so clips cut now would be thrown away. If late11gen.cjs is run again, take them out again: SC13-S001 S008 S010, SC14-S002 S004 S007 S009, SC15-S009, SC16-S002, SC18-S007, SC20-S001 S002, SC22-S001 S003 S005 S007 S009 S011. All 78 Spanish lines in that voice stay out of any list of existing clips to cut.
