#!/usr/bin/env node
'use strict';
// tools/course-optimization/deu-at-wennst-fertig-2026-12-03.cjs — deu_at_for_eng: "wennst fertig bist" prompted
// "when you are finished" everywhere, debut included (Aran, 3 Dec 2026, "austrian" item on /d/370fab58; job #365).
// Same change job #70·AO made in deu_for_eng. The German is untouched; only the English (known) side moves.
//
// Scope, re-derived from the live course: every seed / LEGO / phrase whose German contains "wennst fertig bist" and whose
// English says "after you finish" or "when you're finished". Plus the three seed-11 LEGO intros (presentation clips):
// they quote the SEED's English ("as in — 'I'd like to be able to speak after you finish'"), so a seed change needs new
// intro clips or the intro speaks the old words.
//
// Writes go ONLY through Popty: POST /api/audio/render (dry run first, library first, one real call per clip, no retries)
// and POST /api/production/deu_at_for_eng/edit-batch (preview, then apply). Each text change and its new clip are in the
// same batch (make before break; old clips are never touched).
//
//   node …/deu-at-wennst-fertig-2026-12-03.cjs dry    <seeds.json> <intros.json>   # plan + audio route dry run
//   RENDER=1 …  run <seeds.json> <intros.json>                                      # + real renders + edit-batch preview
//   RENDER=1 APPLY_CONFIRM=1 …  run <seeds.json> <intros.json>                      # + apply (undo kept in the log)
//   node …/deu-at-wennst-fertig-2026-12-03.cjs verify <seeds.json> <applied-log.json>
//   seeds.json  = GET /api/production/deu_at_for_eng/seeds
//   intros.json = node tools/check-intro-mirror.cjs deu_at_for_eng --seeds 11 --json
const fs = require('fs');
const path = require('path');

const COURSE = 'deu_at_for_eng';
const AGENT = 'deu-at-wennst-fertig (job #365)';
const PURPOSE = 'Aran 3 Dec: wennst fertig bist -> when you are finished';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const CHUNK = /wennst fertig bist/i;
const OLD_EN = /after you finish|when you're finished/i;
const NEW_EN = 'when you are finished';

const swap = (t) => String(t).replace(OLD_EN, NEW_EN);

function plan(api, intros) {
  const rows = [];
  for (const s of api.seeds) {
    if (CHUNK.test(s.target_text) && OLD_EN.test(s.known_text)) rows.push({ kind: 'seed', id: `seed ${s.seed_number}`, seed_number: s.seed_number, target: s.target_text, before: s.known_text, after: swap(s.known_text), oldClip: s.known_audio_id });
    for (const l of s.legos) {
      if (CHUNK.test(l.target_text) && OLD_EN.test(l.known_text)) rows.push({ kind: 'lego', id: l.lego_id, lego_id: l.lego_id, target: l.target_text, before: l.known_text, after: swap(l.known_text), oldClip: l.known_audio_id, pres: l.presentation_audio_id });
      for (const p of l.basket_phrases) if (CHUNK.test(p.target_text) && OLD_EN.test(p.known_text)) rows.push({ kind: 'phrase', id: p.id.split(':')[1], phrase_id: p.id, target: p.target_text, before: p.known_text, after: swap(p.known_text), oldClip: p.known_audio_id });
    }
  }
  // Intros of the LEGOs of any seed whose English changes: the intro quotes the seed's English (and its own LEGO's).
  const seedChanges = new Map(rows.filter((r) => r.kind === 'seed').map((r) => [r.seed_number, r]));
  const legoChanges = new Map(rows.filter((r) => r.kind === 'lego').map((r) => [r.lego_id, r]));
  const introRows = [];
  for (const r of (intros && intros.rows) || []) {
    if (r.kind !== 'lego' || !seedChanges.has(r.seed)) continue;
    const sc = seedChanges.get(r.seed);
    let after = r.intro.split(sc.before).join(sc.after);
    const lc = legoChanges.get(r.id);
    if (lc) after = after.split(`'${lc.before}'`).join(`'${lc.after}'`);
    if (after === r.intro) throw new Error(`intro of ${r.id} does not quote the seed English: ${r.intro}`);
    introRows.push({ kind: 'intro', id: `${r.id} intro`, lego_id: r.id, before: r.intro, after, oldClip: r.link });
  }
  return { rows, introRows };
}

async function post(url, body) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  } catch (e) { return { status: 0, body: { ok: false, error: String((e.cause && e.cause.code) || e.name) } }; }
}

function editOps(p, clip) {
  const ops = [], links = [];
  for (const r of p.rows) {
    const expect = { known_text: r.before, known_audio_id: r.oldClip || null };
    if (r.kind === 'seed') { ops.push({ op: 'seed.update', seed_number: r.seed_number, set: { known_text: r.after }, expect }); links.push({ op: 'audio.link', target: 'seed', seed_number: r.seed_number, slot: 'known', audio_id: clip('known', r.after) }); }
    if (r.kind === 'lego') { ops.push({ op: 'lego.update', lego_id: r.lego_id, set: { known_text: r.after }, expect }); links.push({ op: 'audio.link', target: 'lego', lego_id: r.lego_id, slot: 'known', audio_id: clip('known', r.after) }); }
    if (r.kind === 'phrase') { ops.push({ op: 'phrase.update', phrase_id: r.phrase_id, set: { known_text: r.after }, expect }); links.push({ op: 'audio.link', target: 'phrase', phrase_id: r.phrase_id, slot: 'known', audio_id: clip('known', r.after) }); }
  }
  for (const r of p.introRows) links.push({ op: 'audio.link', target: 'lego', lego_id: r.lego_id, slot: 'presentation', audio_id: clip('presentation', r.after) });
  return ops.concat(links);
}

async function main() {
  const [mode, seedsFile, second] = process.argv.slice(2);
  const api = JSON.parse(fs.readFileSync(seedsFile, 'utf8'));
  if (mode === 'verify') return verify(api, JSON.parse(fs.readFileSync(second, 'utf8')));
  if (mode === 'apply') {
    // Apply the ops a clean preview log holds (its clips already made): no second render call, which the route might
    // answer REPEAT. The door's `expect` guards drift: the batch is refused whole if any row moved since the preview.
    const log = JSON.parse(fs.readFileSync(second, 'utf8'));
    if (!log.ops || log.preview.error) throw new Error('not a clean preview log');
    const res = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: log.ops, apply: true });
    log.applied = { at: new Date().toISOString(), status: res.status, eventId: res.body.event_id || null, undoFile: res.body.undo_file || null, undo: res.body.undo_ops || null, error: res.status === 200 ? undefined : res.body };
    console.log(`edit-batch APPLY: HTTP ${res.status}; event ${log.applied.eventId}; undo_file ${log.applied.undoFile} ${log.applied.error ? JSON.stringify(res.body).slice(0, 400) : ''}`);
    const f = second.replace(/-preview-/, '-applied-'); fs.writeFileSync(f, JSON.stringify(log, null, 2));
    return console.log('log (undo inside):', f);
  }
  const p = plan(api, JSON.parse(fs.readFileSync(second, 'utf8')));
  for (const r of [...p.rows, ...p.introRows]) console.log(`${r.id.padEnd(16)} ${JSON.stringify(r.before)} -> ${JSON.stringify(r.after)}`);
  const asks = new Map();
  for (const r of p.rows) asks.set(`known\u0000${r.after}`, { role: 'known', text: r.after });
  for (const r of p.introRows) asks.set(`presentation\u0000${r.after}`, { role: 'presentation', text: r.after });
  const log = { job: '#365', started: new Date().toISOString(), plan: p, asks: [...asks.values()] };
  let chars = 0;
  for (const a of log.asks) {
    const d = await post(`${POPTY}/api/audio/render`, { courseCode: COURSE, role: a.role, text: a.text, purpose: PURPOSE, dryRun: true });
    const ok = d.status === 200 && d.body.ok !== false;
    const w = ok && d.body.source !== 'library' ? (d.body.wouldSpendChars ?? a.text.length) : 0;
    chars += w;
    a.dry = { status: d.status, source: d.body.source, audioId: d.body.audioId, voiceId: d.body.voiceId, chars: w, error: ok ? undefined : d.body };
    console.log(`dry ${a.role.padEnd(12)} ${String(d.status)} ${String(d.body.source).padEnd(14)} ${w} ${JSON.stringify(a.text)}${ok ? '' : ' ' + JSON.stringify(d.body).slice(0, 200)}`);
  }
  const refused = log.asks.filter((a) => a.dry.error);
  console.log(`dry run: ${log.asks.length} asks, ${log.asks.filter((a) => a.dry.source === 'library').length} library, ${chars} chars to render, ${refused.length} refused`);
  const out = process.env.LOG_DIR || process.cwd();
  const save = (n) => { const f = path.join(out, `deu-at-wennst-${n}-${log.started.replace(/[:.]/g, '-')}.json`); fs.writeFileSync(f, JSON.stringify(log, null, 2)); return f; };
  if (mode === 'dry' || process.env.RENDER !== '1') return console.log('dry log:', save('dry'));
  if (refused.length) return console.log('STOP: refused in dry run; nothing rendered', save('stopped'));
  if (chars > 1000) return console.log(`STOP: ${chars} chars > 1000 (brief's price); nothing rendered`, save('stopped'));
  for (const a of log.asks) {
    const r = await post(`${POPTY}/api/audio/render`, { courseCode: COURSE, role: a.role, text: a.text, purpose: PURPOSE });
    a.real = { status: r.status, source: r.body.source, audioId: r.body.audioId, voiceId: r.body.voiceId, charsSpent: r.body.charsSpent, error: r.status === 200 && r.body.ok !== false && r.body.audioId ? undefined : r.body };
    if (a.real.error) { console.log('REFUSED', a.role, JSON.stringify(a.text), r.status, JSON.stringify(r.body).slice(0, 300)); return console.log('no retry; nothing applied', save('render-refused')); }
  }
  log.charsSpent = log.asks.reduce((s, a) => s + ((a.real && a.real.charsSpent) || 0), 0);
  console.log(`clips: ${log.charsSpent} chars spent`);
  const m = new Map(log.asks.map((a) => [`${a.role}\u0000${a.text}`, a.real.audioId]));
  const ops = editOps(p, (role, text) => { const id = m.get(`${role}\u0000${text}`); if (!id) throw new Error(`no clip ${role} ${text}`); return id; });
  log.ops = ops;
  const prev = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops });
  log.preview = { status: prev.status, error: prev.status === 200 && prev.body.ok !== false ? undefined : prev.body };
  console.log(`edit-batch preview: HTTP ${prev.status} ${JSON.stringify(prev.body.error || prev.body.code || '').slice(0, 400)}`);
  if (log.preview.error) return console.log('preview refused:', save('preview-refused'));
  if (process.env.APPLY_CONFIRM !== '1') return console.log('preview only:', save('preview'));
  const res = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops, apply: true });
  log.applied = { status: res.status, eventId: res.body.event_id || null, undoFile: res.body.undo_file || null, undo: res.body.undo_ops || null, error: res.status === 200 ? undefined : res.body };
  console.log(`edit-batch APPLY: HTTP ${res.status}; event ${log.applied.eventId}; undo_file ${log.applied.undoFile}`);
  console.log('log (undo inside):', save('applied'));
}

/** After applying: every planned row reads the new English and links the clip the log says. Exit 1 on any breach. */
function verify(api, log) {
  const clip = new Map(log.asks.map((a) => [`${a.role}\u0000${a.text}`, a.real && a.real.audioId]));
  const seeds = new Map(api.seeds.map((s) => [s.seed_number, s]));
  const legos = new Map(), phrases = new Map();
  for (const s of api.seeds) for (const l of s.legos) { legos.set(l.lego_id, l); for (const p of l.basket_phrases) phrases.set(p.id, p); }
  const bad = [];
  for (const r of log.plan.rows) {
    const live = r.kind === 'seed' ? seeds.get(r.seed_number) : r.kind === 'lego' ? legos.get(r.lego_id) : phrases.get(r.phrase_id);
    const want = clip.get(`known\u0000${r.after}`);
    const ok = live && live.known_text === r.after && live.known_audio_id === want;
    console.log(`${ok ? 'OK ' : 'BAD'} ${r.id.padEnd(14)} ${JSON.stringify(live && live.known_text)} ${live && live.known_audio_id}`);
    if (!ok) bad.push(r.id);
  }
  for (const r of log.plan.introRows) {
    const live = legos.get(r.lego_id), want = clip.get(`presentation\u0000${r.after}`);
    const ok = live && live.presentation_audio_id === want;
    console.log(`${ok ? 'OK ' : 'BAD'} ${r.id.padEnd(14)} presentation ${live && live.presentation_audio_id}`);
    if (!ok) bad.push(r.id);
  }
  let left = 0;
  for (const s of api.seeds) { if (CHUNK.test(s.target_text) && OLD_EN.test(s.known_text)) left++; for (const l of s.legos) { if (CHUNK.test(l.target_text) && OLD_EN.test(l.known_text)) left++; for (const p of l.basket_phrases) if (CHUNK.test(p.target_text) && OLD_EN.test(p.known_text)) left++; } }
  console.log(`verify: ${bad.length} breaches; ${left} in-scope rows still on the old English`);
  process.exitCode = bad.length || left ? 1 : 0;
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { plan, editOps, swap };
