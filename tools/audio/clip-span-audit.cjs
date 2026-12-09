#!/usr/bin/env node
'use strict';
// Read-only provider-span audit. No audio decoding, transcription or provider calls.
// Run only after landing on main. Whole-voice reads require the nightly QA copy:
//   node tools/audio/clip-span-audit.cjs --id UUID
//   node tools/audio/clip-span-audit.cjs --voice cartesia_UUID
// Evidence is stored outside the checkout; missing timings are explicitly unmeasured.
const fs = require('fs');
const { evidencePath } = require('../lib/evidence-path.cjs');
const db = require('../../services/shared/agent-db.cjs');

function spanFact(row) {
  const wt = row.word_timings;
  const valid = wt && Array.isArray(wt.ends) && wt.ends.length && wt.ends.every(x => Number.isFinite(x) && x >= 0);
  const durationMs = Number(row.duration_ms);
  if (!valid || !Number.isFinite(durationMs) || durationMs <= 0) return { ...row, spanStatus: 'unmeasured' };
  const finalEndMs = Math.round(Math.max(...wt.ends) * 1000);
  const overrunMs = finalEndMs - durationMs;
  // 80ms is one Cartesia timestamp frame. An overrun is evidence of disagreement,
  // not proof of missing speech: verify served bytes before selecting a repair.
  return { ...row, finalEndMs, overrunMs, spanStatus: overrunMs > 80 ? 'span-past-file' : 'within-file' };
}
async function main(args) {
  const arg = n => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
  const id = arg('--id'), voice = arg('--voice');
  if ((!id && !voice) || (id && voice) || (id && !db.UUID.test(id))) throw new Error('use --id UUID OR --voice VOICE');
  const pg = await db.connect();
  let rows, database;
  try {
    database = (await pg.query('SELECT current_database() AS name')).rows[0].name;
    if (voice && !/^ssi_copy_/.test(database)) throw new Error('whole-voice audit requires the nightly QA copy');
    const cols = 'id::text AS id, course_code, role, language, voice_id, text, origin, created_at, audio_revision, s3_key, duration_ms, word_timings';
    rows = id ? await db.clipsById(pg, [id], { cols }) : (await pg.query(`SELECT ${cols} FROM course_audio WHERE voice_id = $1`, [voice])).rows;
  } finally { await pg.end(); }
  const facts = rows.map(spanFact);
  const result = { at: new Date().toISOString(), database, id, voice, count: facts.length,
    counts: facts.reduce((m, r) => { m[r.spanStatus] = (m[r.spanStatus] || 0) + 1; return m; }, {}),
    suspectIds: facts.filter(r => r.spanStatus === 'span-past-file').map(r => r.id), rows: facts };
  const out = evidencePath(`208-cafe/${id || 'tom006'}-spans.json`);
  fs.writeFileSync(out, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ ...result, rows: id ? facts : undefined, suspectIds: undefined, evidencePath: out }, null, 2));
}
module.exports = { spanFact };
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
