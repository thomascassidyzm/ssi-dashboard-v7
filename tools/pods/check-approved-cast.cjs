#!/usr/bin/env node
'use strict';
// Read-only: does EVERY clip a pod line holds speak in the voice approved for THAT line? (cs #149, 2026-12-29)
//
// WHY, when pod-cast-gate.cjs already checks the clips: the gate asks whether a voice is anywhere in the pod's STORED cast,
// so a man's line in the woman's voice passes, and a cast that was never updated passes too. A re-recorded pod needs the
// stricter question before learners get it: this line, this side, this one voice, named in a file a person approved.
// Nothing here trusts the switch plan: the rows and clips are read from the database after the switch.
//
// Checked on every line, course language and English: whole line, sentence clips, drill pieces (the gate's own five SLOTS).
//   voice      the clip speaks in any voice but the approved one, or has no voice on record
//   dangling   the id has no course_audio row
//   missing    no whole-line clip, or a gap inside the sentence clips
//   sentences  a line of several sentences without one clip each on both sides, or a lone sentence clip
//   words      the clip's words are not the line's words (whole line equal; sentence clips joined equal; drill pieces inside it)
//   cast       a line the approved file does not name, or a name with no line
//   left       a line pod-rerecord's plan could not settle (switch-left.json)
//
// APPROVED FILE: { podId, voices: { target: {m, f}, known: {m, f} }, lines: { "SC01-S001": { target: "m", known: "m", sentences?: 2 } } }
//   `sentences` is only for a language that writes no full stops (Thai): how many sentences the line really has.
//
//   node tools/pods/check-approved-cast.cjs <approved.json> [--left switch-left.json] [--out report.json]
// Exit 0 = every line clean; 2 = faults, all listed. Writes nothing to the database.
const fs = require('fs');
const path = require('path');
const { SLOTS, dense, loadPodForCastCheck } = require('./pod-cast-gate.cjs');
const { sentenceCount } = require('./switch-pod-clip-pointers.cjs');

const bare = (v) => String(v || '').trim().toLowerCase().replace(/^(xai|azure|cartesia|elevenlabs|google)_/, '');
const lineKey = (id) => String(id).split(':').pop();
const list = (v) => (Array.isArray(v) ? v : []);

/** Pure. rows + clips as loadPodForCastCheck returns them. */
function checkApprovedCast({ rows, clips, approved, left = [] }) {
  const faults = [];
  const checked = Object.fromEntries(SLOTS.map((s) => [s.field, { lines: 0, clips: 0 }]));
  const seen = new Set();
  for (const side of ['target', 'known']) for (const sex of ['m', 'f']) {
    if (!approved?.voices?.[side]?.[sex]) throw new Error(`approved file names no ${side} voice for ${sex}`);
  }
  for (const row of rows) {
    const key = lineKey(row.id);
    const fault = (kind, field, detail, extra = {}) => faults.push({ line: key, speaker: row.speaker, kind, field, detail, ...extra });
    seen.add(key);
    const want = approved.lines?.[key];
    if (!want) { fault('cast', null, 'not in the approved file'); continue; }
    const several = want.sentences ?? Math.max(sentenceCount(row.target_text), sentenceCount(row.known_text));
    for (const slot of SLOTS) {
      if (!(slot.field in row)) throw new Error(`${slot.field} was not read`);
      const voice = approved.voices[slot.side][want[slot.side]];
      if (!voice) { fault('cast', slot.field, `approved file gives no ${slot.side} voice for this line`); continue; }
      const raw = slot.kind === 'whole' ? [row[slot.field]] : list(row[slot.field]);
      const ids = raw.filter(Boolean);
      if (ids.length) checked[slot.field].lines++;
      if (!slot.sparse && ids.length < raw.length) fault('missing', slot.field, slot.kind === 'whole' ? 'no whole-line clip' : `${raw.length - ids.length} gap(s) in the sentence clips`);
      if (slot.kind === 'split' && !slot.sparse) {
        const need = several > 1 ? several : 0;
        if (ids.length !== need) fault('sentences', slot.field, `${ids.length} sentence clip(s), needs ${need}`);
      }
      for (const id of ids) {
        const clip = clips[id];
        if (!clip) { fault('dangling', slot.field, `clip ${id} has no course_audio row`, { clip: id }); continue; }
        checked[slot.field].clips++;
        if (bare(clip.voice_id) !== bare(voice)) fault('voice', slot.field, `speaks in ${clip.voice_id || 'no recorded voice'}, approved is ${voice}`, { clip: id });
      }
      const texts = ids.map((id) => dense(clips[id]?.text));
      if (!ids.length || ids.some((id) => !clips[id])) continue; // already reported
      const line = dense(row[slot.textField]);
      const ok = slot.sparse ? texts.every((t) => t && line.includes(t)) : texts.join('') === line;
      if (!ok) fault('words', slot.field, `clip says "${ids.map((id) => clips[id].text).join(' | ')}", line says "${row[slot.textField]}"`);
    }
  }
  for (const key of Object.keys(approved.lines || {})) if (!seen.has(key)) faults.push({ line: key, kind: 'cast', field: null, detail: 'approved, but the pod has no such line' });
  const byOrder = new Map(rows.map((r) => [r.global_order, lineKey(r.id)])); // the plan names a line by its running order
  for (const l of left) faults.push({ line: l.id ? lineKey(l.id) : byOrder.get(l.g) ?? `#${l.g}`, kind: 'left', field: null, detail: l.why || 'the plan could not settle this line' });
  const tally = {};
  for (const f of faults) tally[f.kind] = (tally[f.kind] || 0) + 1;
  return { ok: rows.length > 0 && !faults.length, lines: rows.length, checked, tally, faults };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  if (!args[0] || args[0].startsWith('--')) { console.error('usage: check-approved-cast.cjs <approved.json> [--left switch-left.json] [--out report.json]'); process.exit(1); }
  const approved = JSON.parse(fs.readFileSync(args[0], 'utf8'));
  const left = opt('--left') ? JSON.parse(fs.readFileSync(opt('--left'), 'utf8')) : [];
  require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });
  require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env.psql'), quiet: true });
  const { Client } = require('pg');
  const pg = new Client({ connectionString: process.env.DATABASE_URL });
  await pg.connect();
  let pod;
  try {
    await pg.query('set default_transaction_read_only = on');
    pod = await loadPodForCastCheck(pg, approved.podId);
  } finally { await pg.end(); }
  if (!pod) { console.error(`no such pod: ${approved.podId}`); process.exit(2); }
  const report = { podId: approved.podId, at: new Date().toISOString(), ...checkApprovedCast({ ...pod, approved, left }) };
  if (opt('--out')) fs.writeFileSync(opt('--out'), JSON.stringify(report, null, 1));
  console.log(`${report.podId}: ${report.lines} lines; ${SLOTS.map((s) => `${s.field} ${report.checked[s.field].clips} clips on ${report.checked[s.field].lines} lines`).join('; ')}`);
  for (const f of report.faults) console.log(`  ${f.line} ${f.kind}${f.field ? ` ${f.field}` : ''}: ${f.detail}`);
  console.log(report.ok ? 'CLEAN: every clip is in its approved voice' : `FAILED: ${JSON.stringify(report.tally)}`);
  if (!report.ok) process.exitCode = 2;
}

module.exports = { checkApprovedCast };

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
