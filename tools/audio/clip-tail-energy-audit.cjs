#!/usr/bin/env node
'use strict';
// Read-only. Land on main before use. Whole-voice SQL is QA-only; bytes always
// come through Popty. --manifest may reuse the QA-only span audit's export.
// --sample 101 selects café plus 100 deterministic, widely spaced recordings.
// --run calibration|full names a resumable evidence directory. No provider calls.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { evidencePath } = require('../lib/evidence-path.cjs');
const db = require('../../services/shared/agent-db.cjs');
const { measureFile, END_ENERGY } = require('../../services/shared/audio-tail-energy.cjs');
const VOICE = 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9';
const CAFE = 'd1bc9030-574d-4e65-b50b-45a0c0123131';
function dedupe(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (row.voice_id !== VOICE || !row.s3_key || row.s3_key.startsWith('pending/')) continue;
    if (!groups.has(row.s3_key)) groups.set(row.s3_key, { ...row, ids: [] });
    const g = groups.get(row.s3_key); g.ids.push(row.id);
    if (row.id === CAFE) Object.assign(g, row);
  }
  return [...groups.values()].sort((a, b) => a.s3_key.localeCompare(b.s3_key));
}
function sampleRows(rows, n) {
  const chosen = new Map();
  const cafe = rows.find(r => r.ids.includes(CAFE));
  if (cafe) chosen.set(cafe.s3_key, cafe);
  for (let i = 0; chosen.size < Math.min(n, rows.length); i++) {
    const r = rows[Math.floor(i * rows.length / n) % rows.length];
    chosen.set(r.s3_key, r);
    // Avoid cycling when a requested sample contains the café already.
    if (i >= n) for (const r of rows) { if (chosen.size >= n) break; chosen.set(r.s3_key, r); }
  }
  return [...chosen.values()];
}
async function main(args) {
  const arg = n => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
  if (arg('--file')) { console.log(JSON.stringify(await measureFile(arg('--file')), null, 2)); return; }
  const name = arg('--run');
  if (!name || !/^[a-z0-9-]+$/.test(name)) throw new Error('--run needs a simple evidence directory name');
  const dir = path.dirname(evidencePath(`214-tail/${name}/manifest.json`));
  const manifestFile = path.join(dir, 'manifest.json');
  let manifest;
  if (fs.existsSync(manifestFile)) manifest = JSON.parse(fs.readFileSync(manifestFile));
  else {
    let source;
    if (arg('--manifest')) source = JSON.parse(fs.readFileSync(arg('--manifest')));
    else {
      const pg = await db.connect();
      try {
        const database = (await pg.query('SELECT current_database() AS name')).rows[0].name;
        if (!/^ssi_copy_/.test(database)) throw new Error('whole-voice audit requires the nightly QA copy');
        const rows = (await pg.query('SELECT id::text AS id, course_code, role, language, voice_id, text, s3_key, audio_revision FROM course_audio WHERE voice_id = $1', [VOICE])).rows;
        source = { database, rows, at: new Date().toISOString() };
      } finally { await pg.end(); }
    }
    if (!/^ssi_copy_/.test(source.database)) throw new Error('manifest must identify a nightly QA copy');
    const all = dedupe(source.rows), n = Number(arg('--sample'));
    if (arg('--sample') && (!Number.isInteger(n) || n < 2)) throw new Error('--sample must be an integer >= 2');
    manifest = { at: new Date().toISOString(), sourceAt: source.at, database: source.database, rowCount: source.rows.length, uniqueRecordingCount: all.length,
      voice: VOICE, sample: n || null, rows: n ? sampleRows(all, n) : all };
    fs.writeFileSync(manifestFile, JSON.stringify(manifest));
  }
  const checkpoint = path.join(dir, 'measurements.jsonl');
  // A killed append may leave a partial final line: discard only that incomplete line.
  let saved = fs.existsSync(checkpoint) ? fs.readFileSync(checkpoint, 'utf8') : '';
  if (saved && !saved.endsWith('\n')) { saved = saved.slice(0, saved.lastIndexOf('\n') + 1); fs.writeFileSync(checkpoint, saved); }
  let results = saved.trim() ? saved.trim().split('\n').map(s => JSON.parse(s)) : [];
  if (args.includes('--retry-errors')) {
    fs.appendFileSync(path.join(dir, 'previous-errors.jsonl'), results.filter(r => r.error).map(r => JSON.stringify(r) + '\n').join(''));
    results = results.filter(r => !r.error);
    fs.writeFileSync(checkpoint, results.map(r => JSON.stringify(r) + '\n').join(''));
  }
  if (results.some(r => r.measurement && r.measurement.thresholds && r.measurement.thresholds.version !== END_ENERGY.version)) throw new Error('detector version changed; use a new run name');
  if (arg('--seed-run')) {
    const seed = arg('--seed-run');
    if (!/^[a-z0-9-]+$/.test(seed) || seed === name) throw new Error('invalid seed run');
    const seedDir = path.dirname(evidencePath(`214-tail/${seed}/manifest.json`));
    const seedManifest = JSON.parse(fs.readFileSync(path.join(seedDir, 'manifest.json')));
    if (seedManifest.database !== manifest.database || seedManifest.sourceAt !== manifest.sourceAt) throw new Error('seed run must use the same QA snapshot');
    const known = new Set(results.map(r => r.s3_key));
    const selected = new Map(manifest.rows.map(r => [r.s3_key, r]));
    const seeds = fs.readFileSync(path.join(seedDir, 'measurements.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
    for (const r of seeds) {
      if (known.has(r.s3_key) || !selected.has(r.s3_key) || !r.sha256 || r.measurement?.flagged == null || r.measurement.thresholds.version !== END_ENERGY.version) continue;
      const imported = { ...r, ids: selected.get(r.s3_key).ids, seededFrom: seed };
      fs.appendFileSync(checkpoint, JSON.stringify(imported) + '\n'); results.push(imported); known.add(r.s3_key);
    }
  }
  const done = new Set(results.map(r => r.s3_key));
  const todo = manifest.rows.filter(r => !done.has(r.s3_key));
  const base = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
  const concurrency = Math.max(1, Math.min(4, Number(arg('--concurrency')) || 2));
  let cursor = 0;
  function summary() {
    const measured = results.filter(r => r.measurement && r.measurement.flagged !== null);
    const flagged = measured.filter(r => r.measurement.flagged);
    const ds = measured.map(r => r.measurement.deltaDb).sort((a, b) => a - b);
    const overall = measured.map(r => r.measurement.tailMinusOverallDb).sort((a, b) => a - b);
    const quantiles = values => Object.fromEntries([0, .1, .25, .5, .75, .9, .95, .99, 1].map(q => [q, values[Math.floor(q * (values.length - 1))] ?? null]));
    const out = { at: new Date().toISOString(), database: manifest.database, sourceAt: manifest.sourceAt, rowCount: manifest.rowCount,
      uniqueRecordingCount: manifest.uniqueRecordingCount, selectedCount: manifest.rows.length, completedCount: results.length, measuredCount: measured.length,
      unmeasuredCount: results.length - measured.length, flaggedCount: flagged.length, flaggedIds: flagged.flatMap(r => r.ids),
      complete: results.length === manifest.rows.length, thresholds: END_ENERGY, deltaQuantiles: quantiles(ds), tailMinusOverallQuantiles: quantiles(overall) };
    const file = path.join(dir, 'summary.json'); fs.writeFileSync(file + '.tmp', JSON.stringify(out, null, 2)); fs.renameSync(file + '.tmp', file);
    console.log(JSON.stringify({ ...out, flaggedIds: undefined }));
  }
  async function worker() {
    while (cursor < todo.length) {
      const row = todo[cursor++];
      const file = path.join(dir, row.id + '.mp3');
      const result = { ...row, at: new Date().toISOString() };
      try {
        let response;
        // A service restart is not thousands of missing recordings. Back off
        // on transport/5xx failures; real missing/moved objects remain gaps.
        for (let attempt = 0; attempt < 8; attempt++) {
          try {
            response = await fetch(`${base}/api/production/audio/${row.id}/stream`, { signal: AbortSignal.timeout(30000) });
            if (response.status < 500) break;
            await response.body?.cancel();
            throw new Error(`stream HTTP ${response.status}`);
          } catch (e) {
            if (attempt === 7) throw e;
            await new Promise(resolve => setTimeout(resolve, Math.min(30000, 1000 * 2 ** attempt)));
          }
        }
        if (!response.ok) throw new Error(`stream HTTP ${response.status}`);
        // Signed redirect identifies the object actually measured; never label moved bytes as the QA object.
        const servedPath = decodeURIComponent(new URL(response.url).pathname);
        if (!servedPath.endsWith('/' + row.s3_key)) throw new Error('live object differs from QA manifest');
        const bytes = Buffer.from(await response.arrayBuffer());
        fs.writeFileSync(file, bytes);
        result.sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
        result.measurement = await measureFile(file);
        if (manifest.sample || result.measurement.flagged) result.file = file;
        else fs.unlinkSync(file);
      } catch (e) { result.error = e.message; if (fs.existsSync(file)) result.file = file; }
      fs.appendFileSync(checkpoint, JSON.stringify(result) + '\n'); results.push(result);
      if (results.length % 100 === 0) summary();
    }
  }
  summary();
  await Promise.all(Array.from({ length: concurrency }, worker)); summary();
}
module.exports = { dedupe, sampleRows };
if (require.main === module) main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exitCode = 1; });
