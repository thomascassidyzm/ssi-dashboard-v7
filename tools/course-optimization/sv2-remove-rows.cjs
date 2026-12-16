#!/usr/bin/env node
'use strict';
// tools/course-optimization/sv2-remove-rows.cjs — cs #245 (Aran 2026-12-16): remove named phrase rows from cym_sv2_for_eng
// through Popty's edit door, each row identified by id + LEGO + exact Welsh + English (row numbers shift, so all must match
// the live seeds export or the run STOPS). Also drops those ids' re-record pins from booth-pins-sv2-fullbuild.json.
// Recorded takes are never touched: phrase.delete removes the row only; clips stay unattached by design.
// rows.json: [{id:"S0001L01B01", lego:"S0001L01", target:"…", known:"…"}]
// Usage: node sv2-remove-rows.cjs --rows rows.json --sv2 sv2-seeds.json --out ops/<dir> [--job 245]   (dry run)
//        APPLY_CONFIRM=1 node … (same args)   # one edit event, undo copied to <out>, pins removed
const fs = require('fs');
const path = require('path');
const COURSE = 'cym_sv2_for_eng';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const PINS_FILE = path.join(__dirname, '../../services/voice-engine/booth-pins-sv2-fullbuild.json');
const sid = (id) => String(id).split(':').pop();

function plan(rows, sv2) {
  const P = new Map();
  for (const s of sv2.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) P.set(sid(p.id), { ...p, _lego: l.lego_id });
  const ops = [], problems = [];
  for (const r of rows) {
    const p = P.get(r.id);
    if (!p) { problems.push(`${r.id}: not in the course`); continue; }
    if (p._lego !== r.lego || p.target_text !== r.target || p.known_text !== r.known) { problems.push(`${r.id}: live row is ${p._lego} "${p.target_text}" / "${p.known_text}"`); continue; }
    if (p.metadata && p.metadata.moved_from) { problems.push(`${r.id}: is a move (reuse by design) — not removed`); continue; }
    ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text } });
  }
  return { ops, problems };
}

function args(argv) { const o = {}; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[++i]; return o; }

async function main() {
  const a = args(process.argv.slice(2));
  for (const k of ['rows', 'sv2', 'out']) if (!a[k]) throw new Error(`missing --${k}`);
  const rd = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const rows = rd(a.rows), job = a.job || '245';
  const { ops, problems } = plan(rows, rd(a.sv2));
  console.log(`${rows.length} rows, ${ops.length} delete ops`);
  if (problems.length) { console.log('STOP:', problems); process.exitCode = 1; return; }
  const post = async (body) => {
    const r = await fetch(`${POPTY}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': `sv2-remove-rows (cs #${job})` }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const dry = await post({ ops });
  console.log(`dry run ${dry.status} ${dry.body.error || ''}`);
  if (dry.status !== 200) { console.log(JSON.stringify(dry.body).slice(0, 3000)); process.exitCode = 1; return; }
  if (process.env.APPLY_CONFIRM !== '1') return;
  const ap = await post({ ops, apply: true });
  fs.mkdirSync(a.out, { recursive: true });
  fs.writeFileSync(path.join(a.out, 'apply.result.json'), JSON.stringify({ ops, result: ap }, null, 1));
  console.log(`APPLIED ${ap.status} event ${ap.body.event_id} undo ${ap.body.undo_file} ${ap.body.error || ''}`);
  if (ap.status !== 200 || !ap.body.event_id) { process.exitCode = 1; return; }
  const cand = [ap.body.undo_file, path.join(process.env.HOME, 'ssi-evidence/ssi-dashboard-v7/ops/course-edit-undo', COURSE, path.basename(ap.body.undo_file || ''))];
  const found = cand.find((c) => c && fs.existsSync(c));
  if (found) fs.copyFileSync(found, path.join(a.out, `${COURSE}.undo.json`)); else console.log('UNDO FILE NOT FOUND LOCALLY:', ap.body.undo_file);
  const gone = new Set(rows.map((r) => r.id));
  const all = rd(PINS_FILE); let dropped = [];
  for (const b of Object.values(all.belts)) { dropped = dropped.concat(b.pins.filter((x) => gone.has(x[0]))); b.pins = b.pins.filter((x) => !gone.has(x[0])); }
  fs.writeFileSync(PINS_FILE, JSON.stringify(all, null, 1) + '\n');
  fs.writeFileSync(path.join(a.out, 'pins-removed.json'), JSON.stringify(dropped, null, 1));
  console.log(`pins removed: ${dropped.length}`);
}
if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { plan };
