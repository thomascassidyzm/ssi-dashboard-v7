#!/usr/bin/env node
'use strict';
// cs #834·AR — Aran, 2026-12-08: "This example - and this example only - needs 'oedd gynnon nhw' to be changed to
// 'Gafon nhw'." ONE row: cym_nv2_for_eng:S1489L02U02. Welsh only; English untouched. No clip relabelled or detached
// (the spoken words change, so the line goes on the re-record cards via NV2_834_PINS). Guarded by `expect`: the row
// must still read the BEFORE text, or the edit door refuses. Never touches any other row.
//   node gafon.cjs           dry run      node gafon.cjs --apply      node gafon.cjs --verify
const fs = require('fs');
const path = require('path');
const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'aran-834-gafon-1208';
const C = 'cym_nv2_for_eng';
const ID = `${C}:S1489L02U02`;
const BEFORE = 'oedd gynnyn nhw banad cryf o goffi ar ôl y pryd o fwyd';
const AFTER = 'gafon nhw banad cryf o goffi ar ôl y pryd o fwyd';
const OUT = path.dirname(__filename);
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');
const hdr = { 'x-agent-id': AGENT };
(async () => {
  if (verify) {
    const r = await (await fetch(`${BASE}/api/production/${C}/seeds?status=all`, { headers: hdr })).json();
    const rows = [];
    for (const s of r.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || [])
      if (p.id === ID && !rows.some((x) => x.id === ID)) rows.push({ id: p.id, target: p.target_text, known: p.known_text, t1: p.target1_audio_id, t2: p.target2_audio_id });
    fs.writeFileSync(`${OUT}/verify.json`, JSON.stringify(rows, null, 1));
    console.log(JSON.stringify(rows, null, 1));
    process.exit(rows.length === 1 && rows[0].target === AFTER ? 0 : 2);
  }
  const body = { ops: [{ op: 'phrase.update', phrase_id: ID, set: { target_text: AFTER }, expect: { target_text: BEFORE } }], apply, previewTiles: !apply };
  const r = await (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST', headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body) })).json();
  fs.writeFileSync(`${OUT}/${apply ? 'applied' : 'dryrun'}.json`, JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1).slice(0, 3000));
})().catch((e) => { console.error(e.message); process.exit(1); });
