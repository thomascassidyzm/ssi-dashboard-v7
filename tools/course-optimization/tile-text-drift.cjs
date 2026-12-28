#!/usr/bin/env node
'use strict';
// tile-text-drift.cjs — find phrases whose STORED tiles (course_practice_phrases.decomposition) no longer spell the
// phrase's target_text, and fix the punctuation-only ones with the same function the edit door now uses (cs #370·AR,
// Aran, before the Welsh v2 launch Wed 9 Dec; follow-on to #368·AR, route fix 1782e26bd).
//
// Why it matters: the learner player trusts served tiles only when they reassemble the displayed phrase
// (whitespace-normalised, LearningPlayer.vue "Strategy 0"); otherwise it re-tiles at runtime and Popty's LEGO
// grouping and highlight are lost. Edits made before 1782e26bd (Deborah's commas, 7-8 Dec) left tiles behind.
//
// Classes, per phrase with tiles:
//   OK     — tiles spell the text (whitespace-normalised, exactly the player's test).
//   PUNCT  — decompositionRefresh.refitTilesToPunctuation() re-fits them: every legoId, order, gloss kept; only
//            punctuation/spacing moves (a new boundary mark becomes a ghost tile, as decomposeText makes it). FIXED by
//            a changeset op set:{decomposition}, expect:{decomposition, target_text} so a row edited since is refused.
//   WORD   — anything else (letters, case or apostrophe differ). LISTED ONLY, never fixed here.
//   (phrases with no tiles are counted, not classed: the player tiles them at runtime either way.)
//
// Reads live through Popty's read route (GET /api/production/<course>/seeds?status=all). Never writes: --changeset
// emits <course>.changeset.jsonl (services/shared/changeset.cjs) + <course>.before.json, applied by
// tools/changeset/apply-changeset.cjs --agent AGENT in quiet hours through Popty's edit door.
//
//   node tools/course-optimization/tile-text-drift.cjs --course <code> [--out <dir>]                 dry run (plan.json)
//   node tools/course-optimization/tile-text-drift.cjs --course <code> --out <dir> --changeset       + changeset, before.json
//   ... --changeset --hold-for <other.changeset.jsonl>   hold back rows a pending changeset touches
//   node tools/course-optimization/tile-text-drift.cjs --course <code> --out <dir> --verify          re-read live: touched
//        rows' text/English/clips/LEGO-id sequence unchanged, tiles spell text; course-wide PUNCT drift must be 0
const { courseArg } = require('../../services/shared/current-course.cjs')
const fs = require('fs');
const path = require('path');
const { refitTilesToPunctuation } = require('../../services/shared/decomposition-refresh.cjs');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'aran-watson-370-tile-punct';
const KEEP = ['target_text', 'known_text', 'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id'];

const ws = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const spelled = (tiles) => tiles.map((b) => (b && typeof b.target === 'string' ? b.target : '')).join('');
const ids = (tiles) => (tiles || []).filter((b) => b && b.legoId).map((b) => b.legoId).join('|');
const glosses = (tiles) => (tiles || []).filter((b) => b && b.legoId).map((b) => `${b.legoId}=${b.known ?? ''}`).join('|');

/** All phrases in the seeds payload (one entry per phrase row). */
function phrasesOf(payload) {
  const out = new Map();
  for (const s of payload.seeds || []) for (const l of s.legos || []) for (const p of l.basket_phrases || []) out.set(p.id, p);
  return [...out.values()];
}

/** Classify one phrase. Pure. */
function classify(p) {
  const tiles = Array.isArray(p.decomposition) && p.decomposition.length ? p.decomposition : null;
  if (!tiles) return { cls: 'NOTILES' };
  if (ws(spelled(tiles)) === ws(p.target_text)) return { cls: 'OK' };
  const refit = refitTilesToPunctuation(tiles, p.target_text || '');
  if (refit && ws(spelled(refit)) === ws(p.target_text) && ids(refit) === ids(tiles) && glosses(refit) === glosses(tiles)) {
    return { cls: 'PUNCT', after: refit };
  }
  return { cls: 'WORD' };
}

function planCourse(payload) {
  const phrases = phrasesOf(payload);
  const counts = { phrases: phrases.length, OK: 0, NOTILES: 0, PUNCT: 0, WORD: 0 };
  const rows = [], word = [], ops = [];
  for (const p of phrases) {
    const c = classify(p);
    counts[c.cls]++;
    if (c.cls === 'WORD') word.push({ id: p.id, text: p.target_text, tiles: spelled(p.decomposition) });
    if (c.cls !== 'PUNCT') continue;
    rows.push({ id: p.id, text: p.target_text, tilesBefore: spelled(p.decomposition), tilesAfter: spelled(c.after),
      blocksBefore: p.decomposition.length, blocksAfter: c.after.length });
    ops.push({ op: 'phrase.update', phrase_id: p.id, set: { decomposition: c.after },
      expect: { decomposition: p.decomposition, target_text: p.target_text } });
  }
  return { counts, rows, word, ops };
}

async function getJson(url) {
  let last;
  for (let i = 1; i <= 4; i++) {
    try { const r = await fetch(url, { headers: { 'x-agent-id': AGENT }, signal: AbortSignal.timeout(300000) }); const j = await r.json(); if (r.ok) return j; last = `HTTP ${r.status}`; }
    catch (e) { last = e.message; }
    await new Promise((res) => setTimeout(res, 15000));
  }
  throw new Error(`read ${url} failed: ${last}`);
}

async function main() {
  const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
  const C = courseArg(arg('--course'));
  if (!C || !/^[a-z_0-9]+$/.test(C)) throw new Error('--course <course_code>');
  const OUT = arg('--out') || path.join(__dirname, '../../ops/370-tile-punct');
  fs.mkdirSync(OUT, { recursive: true });
  const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`);
  const plan = planCourse(data);
  // --hold-for <changeset>: rows another pending changeset touches are held back (counted, not opped), so this one
  // never collides with it (cs #370·AR: #316's link ops expect the current tiles).
  const holdFile = arg('--hold-for');
  if (holdFile && !process.argv.includes('--verify')) {
    const held = new Set(require('../../services/shared/changeset.cjs').read(holdFile).ops.map((o) => o.phrase_id));
    const keep = plan.ops.map((o) => !held.has(o.phrase_id));
    plan.heldFor = { file: holdFile, rows: plan.rows.filter((r, i) => !keep[i]).map((r) => r.id) };
    plan.rows = plan.rows.filter((r, i) => keep[i]); plan.ops = plan.ops.filter((o, i) => keep[i]);
  }

  if (process.argv.includes('--verify')) {
    const live = new Map(phrasesOf(data).map((p) => [p.id, p]));
    const bf = path.join(OUT, `${C}.before.json`);
    const before = fs.existsSync(bf) ? JSON.parse(fs.readFileSync(bf, 'utf8')) : { phrases: {} };
    const bad = [];
    for (const [id, was] of Object.entries(before.phrases)) {
      const p = live.get(id);
      if (!p) { bad.push(`${id} missing`); continue; }
      for (const k of KEEP) if ((p[k] ?? null) !== (was[k] ?? null)) bad.push(`${id} ${k}: '${was[k]}' -> '${p[k]}'`);
      if (ids(p.decomposition) !== was.legoIds) bad.push(`${id} LEGO links changed: ${was.legoIds} -> ${ids(p.decomposition)}`);
      if (glosses(p.decomposition) !== was.glosses) bad.push(`${id} tile glosses changed`);
      if (ws(spelled(p.decomposition || [])) !== ws(p.target_text)) bad.push(`${id} tiles still do not spell its text`);
    }
    const v = { course: C, at: new Date().toISOString(), rowsChecked: Object.keys(before.phrases).length, bad,
      recount: plan.counts };
    fs.writeFileSync(path.join(OUT, `${C}.verify.json`), JSON.stringify(v, null, 1));
    console.log(JSON.stringify(v, null, 1));
    process.exit(bad.length || plan.counts.PUNCT ? 2 : 0);
  }

  fs.writeFileSync(path.join(OUT, `${C}.plan.json`), JSON.stringify({ course: C, at: new Date().toISOString(), counts: plan.counts, heldFor: plan.heldFor || null, rows: plan.rows, word: plan.word }, null, 1));
  console.log(JSON.stringify({ course: C, ...plan.counts, toFix: plan.ops.length, held: plan.heldFor ? plan.heldFor.rows.length : 0 }));
  if (!process.argv.includes('--changeset')) return;
  const byId = new Map(phrasesOf(data).map((p) => [p.id, p]));
  const before = { course: C, at: new Date().toISOString(), phrases: {} };
  for (const r of plan.rows) {
    const p = byId.get(r.id);
    before.phrases[r.id] = { ...Object.fromEntries(KEEP.map((k) => [k, p[k] ?? null])), legoIds: ids(p.decomposition), glosses: glosses(p.decomposition), tiles: spelled(p.decomposition) };
  }
  fs.writeFileSync(path.join(OUT, `${C}.before.json`), JSON.stringify(before, null, 1));
  const file = require('../../services/shared/changeset.cjs').write(path.join(OUT, `${C}.changeset.jsonl`),
    { course: C, job: '#370·AR', why: 'stored tiles re-fitted to punctuation-only phrase edits (refitTilesToPunctuation); links, glosses, text and clips untouched',
      source: 'live via Popty GET /seeds?status=all' }, plan.ops);
  console.log(`changeset ${file} (${plan.ops.length} ops) — apply: node tools/changeset/apply-changeset.cjs ${file} --agent ${AGENT}`);
}

module.exports = { AGENT, classify, planCourse, phrasesOf };
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
