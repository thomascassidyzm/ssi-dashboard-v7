#!/usr/bin/env node
// cs #197: markdown band table from a sv2-under-minimum-reuse output json. Read-only.
// Booth cost per still-needed phrase: 2 Welsh takes + 1 English take; English is an UPPER BOUND
// until the text is drafted (dedup against existing English clips happens per draft).
const r = require(require('path').resolve(process.argv[2]));
const row = (n, a) => `| ${n} | ${a.legos} | ${a.missing} | ${a.reused} | ${a.fixedByReuse} | ${a.stillNeeded} | ${a.stillNeeded * 2} | ≤${a.stillNeeded} | ≤${a.stillNeeded * 3} |`;
console.log('| Belt | Short LEGOs | Phrases missing | Filled by reuse | LEGOs fully fixed by reuse | Still needed (new) | Welsh takes (×2) | English takes (≤) | Booth total (≤×3) |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const [b, a] of Object.entries(r.belts)) console.log(row(b, a));
console.log(row('**Total**', r.totals));
