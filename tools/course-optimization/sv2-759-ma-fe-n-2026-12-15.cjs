#!/usr/bin/env node
'use strict';
// tools/course-optimization/sv2-759-ma-fe-n-2026-12-15.cjs — cs #759, part B that #752 held (Aran said Y, 15 Dec 13:45Z).
//
// South v2 says "ma fe'n" / "ma fe'r", not "mae e'n" / "mae e'r". Changes the Welsh (target) of the three taught LEGOs
// S1130L03 "mae e'n ffrind i fi", S1222L03 "beth mae e'n moyn", S1293L03 "ble mae e'n mynd i" (text + components) and
// of every phrase row whose Welsh says "mae e'n"/"mae e'r" (52 rows on 15 Dec). English is never touched. The spoken
// words change, so the Welsh takes are unlinked (the text-change trigger does it; the dry run shows it) and the rows
// are pinned for Dan + Eleri in services/voice-engine/booth-wanted-phrases.cjs (SV2_759_*).
// Writes go through POST /api/production/cym_sv2_for_eng/edit-batch only, in small batches (dry run unless
// APPLY_CONFIRM=1); each batch's undo file name is printed and written to OUT_DIR.
//   curl -s "http://localhost:3470/api/production/cym_sv2_for_eng/seeds" > seeds.json
//   node tools/course-optimization/sv2-759-ma-fe-n-2026-12-15.cjs seeds.json
//   APPLY_CONFIRM=1 OUT_DIR=ops/759-sv2-ma-fe-n node tools/course-optimization/sv2-759-ma-fe-n-2026-12-15.cjs seeds.json
const fs = require('fs');
const path = require('path');
const COURSE = 'cym_sv2_for_eng';
const AGENT = 'sv2-ma-fe-n (cs #759)';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const LEGOS = ['S1130L03', 'S1222L03', 'S1293L03'];
const RE = /\bmae e([’'])(n|r)\b/g;
const fix = (s) => String(s).replace(RE, 'ma fe$1$2');
const sid = (id) => String(id).split(':').pop();
const BATCH = Number(process.env.BATCH || 10);

function plan(api) {
  const ops = [], rows = [], problems = [];
  for (const s of api.seeds) for (const l of s.legos || []) {
    if (LEGOS.includes(l.lego_id)) {
      if (!RE.test(l.target_text)) problems.push(`${l.lego_id} no longer says mae e'n`);
      RE.lastIndex = 0;
      const comps = (l.components || []).map((c) => ({ ...c, target: fix(c.target) }));
      ops.push([{ op: 'lego.update', lego_id: l.lego_id, expect: { target_text: l.target_text, known_text: l.known_text },
        set: { target_text: fix(l.target_text), components: comps } }]);
      rows.push(['lego', l.lego_id, l.id, l.target_text, fix(l.target_text)]);
    }
    for (const p of l.basket_phrases || []) {
      RE.lastIndex = 0;
      if (!RE.test(p.target_text)) continue;
      RE.lastIndex = 0;
      ops.push([{ op: 'phrase.update', phrase_id: p.id, expect: { target_text: p.target_text, known_text: p.known_text },
        set: { target_text: fix(p.target_text) } }]);
      rows.push(['phrase', sid(p.id), p.phrase_role, p.target_text, fix(p.target_text)]);
    }
  }
  if (rows.filter((r) => r[0] === 'lego').length !== 3) problems.push('expected 3 LEGOs');
  return { ops: ops.flat(), rows, problems };
}

async function main() {
  const file = process.argv[2]; if (!file) throw new Error('usage: <fresh seeds.json>');
  const p = plan(JSON.parse(fs.readFileSync(file, 'utf8')));
  for (const r of p.rows) console.log('  ', r.join(' | '));
  console.log(`${p.rows.length} rows, ${p.ops.length} ops`);
  if (p.problems.length) { console.log('STOP:', p.problems); process.exitCode = 1; return; }
  const post = async (body) => { const r = await fetch(`${POPTY}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const out = process.env.OUT_DIR; if (out) fs.mkdirSync(out, { recursive: true });
  for (let i = 0; i < p.ops.length; i += BATCH) {
    const ops = p.ops.slice(i, i + BATCH), n = i / BATCH + 1;
    const dry = await post({ ops });
    console.log(`batch ${n} dry ${dry.status} ${dry.body.error || ''}`);
    if (dry.status !== 200) { console.log(JSON.stringify(dry.body).slice(0, 3000)); process.exitCode = 1; return; }
    if (out && n === 1) fs.writeFileSync(path.join(out, 'dry-batch1.json'), JSON.stringify(dry.body, null, 1));
    if (process.env.APPLY_CONFIRM !== '1') continue;
    const ap = await post({ ops, apply: true });
    if (out) fs.writeFileSync(path.join(out, `batch${n}.result.json`), JSON.stringify({ ops, result: ap }));
    console.log(`  APPLIED ${ap.status} event ${ap.body.event_id} undo ${ap.body.undo_file} ${ap.body.error || ''}`);
    if (ap.status !== 200) { process.exitCode = 1; return; }
  }
}
if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { plan, fix };
