#!/usr/bin/env node
'use strict';
// Turns north.tsv / south.tsv (hand-drafted debut BUILD/USE lines) into drafts.json for step 2 and
// review-items-<side>.json for the review page. No database access.
const fs = require('fs'); const path = require('path');
const sides = { north: 'cym_nv2_for_eng', south: 'cym_sv2_for_eng' };
const out = { status: 'DRAFT — awaiting Aran approval; not applied', drafted: '2026-12-09', job: '#820', courses: {} };
for (const [side, course] of Object.entries(sides)) {
  const legos = []; let cur;
  for (const line of fs.readFileSync(path.join(__dirname, `${side}.tsv`), 'utf8').split('\n').filter(Boolean)) {
    const f = line.split('\t');
    if (f[0] === 'L') { cur = { lego_id: f[1], known: f[2], target: f[3], build: [], use: [] }; legos.push(cur); }
    else (f[0] === 'B' ? cur.build : cur.use).push({ known: f[1], target: f[2] });
  }
  out.courses[course] = legos;
  const items = legos.map((l) => ({ id: l.lego_id, source: `${l.lego_id}  ${l.target} = ${l.known}`,
    proposed: [...l.build.map((p, i) => `B${i + 1}  ${p.target} = ${p.known}`), ...l.use.map((p, i) => `U${i + 1}  ${p.target} = ${p.known}`)].join('\n') }));
  items.unshift({ id: 'approve-all', source: `Approve all ${legos.length} LEGOs below (${legos.length * 8} lines)`, proposed: 'Accept = keep all these drafts. Reject or reword a single LEGO below only if it needs it.' });
  fs.writeFileSync(path.join(__dirname, `review-items-${side}.json`), JSON.stringify(items, null, 1));
}
fs.writeFileSync(path.join(__dirname, 'drafts.json'), JSON.stringify(out, null, 1));
