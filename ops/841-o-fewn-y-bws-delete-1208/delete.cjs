#!/usr/bin/env node
'use strict';
// cs #841·AR — Aran, 2026-12-08: "This one needs deleting, it just doesn't work." ONE row:
// cym_nv2_for_eng:S1498L04U06 'mae o’n sefyll o fewn y bws draw acw' / 'he’s standing inside the bus over there'.
// phrase.delete only: no clip is deleted or detached, no other row touched. The row is re-read just before
// applying and refused unless it still reads the expected texts.
//   node delete.cjs           dry run      node delete.cjs --apply      node delete.cjs --verify
const fs = require('fs');
const path = require('path');
const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'aran-841-bws-delete-1208';
const C = 'cym_nv2_for_eng';
const ID = `${C}:S1498L04U06`;
const TARGET = 'mae o’n sefyll o fewn y bws draw acw';
const LEGO = 'S1498L04';
const OUT = path.dirname(__filename);
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');
const hdr = { 'x-agent-id': AGENT };
async function read() {
  const r = await (await fetch(`${BASE}/api/production/${C}/seeds?status=all`, { headers: hdr })).json();
  const rows = []; let legoCount = 0;
  for (const s of r.seeds) for (const l of s.legos || []) {
    if (l.lego_id === LEGO) legoCount = (l.basket_phrases || []).length;
    for (const p of l.basket_phrases || []) if (p.id === ID && !rows.some((x) => x.id === ID)) rows.push({ id: p.id, target: p.target_text, known: p.known_text });
  }
  return { rows, legoCount };
}
(async () => {
  const { rows, legoCount } = await read();
  if (verify) {
    const out = { present: rows.length, lego: LEGO, remainingBasketPhrases: legoCount };
    fs.writeFileSync(`${OUT}/verify.json`, JSON.stringify(out, null, 1));
    console.log(JSON.stringify(out));
    process.exit(rows.length === 0 ? 0 : 2);
  }
  if (rows.length !== 1 || rows[0].target !== TARGET) { console.error('row missing or changed: ' + JSON.stringify(rows)); process.exit(3); }
  const body = { ops: [{ op: 'phrase.delete', phrase_id: ID }], apply };
  const r = await (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST', headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body) })).json();
  fs.writeFileSync(`${OUT}/${apply ? 'applied' : 'dryrun'}.json`, JSON.stringify(r, null, 1));
  console.log(JSON.stringify(r, null, 1).slice(0, 3000));
})().catch((e) => { console.error(e.message); process.exit(1); });
