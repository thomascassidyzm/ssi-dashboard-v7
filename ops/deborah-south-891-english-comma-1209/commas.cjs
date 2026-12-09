#!/usr/bin/env node
'use strict';
// Deborah 9 Dec 08:04Z, Welsh v2 SOUTH (cym_sv2_for_eng) LEGO proof #891 = S1402L01 (lego-proof n=891):
// "#574 has a comma in the Welsh, but missing in the English". English 'yes that’s' -> 'yes, that’s'. Welsh is a guard,
// never written. Every clip kept. Copy of ops/deborah-welsh-commas-english-1208/commas.cjs (event 70a926b2), one row.
// An English-only LEGO edit only refreshes tile GLOSSES (op tiles.gloss, #298·AQ); --apply refuses if a tiles.refresh
// (re-tile/re-resolve) would rewrite anything.
//   node commas.cjs | --apply | --verify
const fs = require('fs');
const path = require('path');
const { buildOps, clipRefs, probeClips, linksKept } = require('../../tools/course-optimization/welsh-question-marks-apply.cjs');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-watson-south-891-english-comma-1209';
const OUT = path.dirname(__filename);
const C = 'cym_sv2_for_eng';
const OTHER = 'cym_nv2_for_eng';
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');

// [S-code, page number, kind, Welsh (unchanged guard), English now, English proposed] — copied verbatim from d/4624a4e1.
const ROWS = [
  ['S1402L01', 891, 'lego', 'ydyn, byddai’n braf', 'yes it would be nice', 'yes, it would be nice'],
];
if (ROWS.length !== 1) throw new Error('ROWS must be the one ruled row');

const loose = (s) => s.normalize('NFC').replace(/[’‘]/g, "'");
// The proposal must be `before` plus exactly one comma; returns that comma's index, or -1.
function commaIndex(before, proposed) {
  if (proposed.length !== before.length + 1) return -1;
  for (let i = 0; i < proposed.length; i++) {
    if (proposed[i] !== before[i]) return proposed[i] === ',' && loose(proposed.slice(0, i) + proposed.slice(i + 1)) === loose(before) ? i : -1;
  }
  return -1;
}

const hdr = { 'x-agent-id': AGENT };
async function getJson(url, tries = 4) {
  let last;
  for (let i = 1; i <= tries; i++) {
    try { const r = await fetch(url, { headers: hdr, signal: AbortSignal.timeout(300000) }); const j = await r.json(); if (r.ok) return j; last = `HTTP ${r.status} ${JSON.stringify(j).slice(0, 200)}`; }
    catch (e) { last = e.message; }
    console.error(`read ${url} ${i} failed: ${last}`); await new Promise((r) => setTimeout(r, 20000));
  }
  throw new Error(`read failed: ${last}`);
}
const post = async (body) => (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST',
  headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) })).json();
const audio = (r) => ({ known: r.known_audio_id || null, target1: r.target1_audio_id || null, target2: r.target2_audio_id || null });

(async () => {
  const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`);
  const phrases = new Map(), legos = new Map();
  for (const s of data.seeds) for (const l of s.legos || []) {
    legos.set(l.lego_id, l);
    for (const p of l.basket_phrases || []) phrases.set(p.id, p);
  }
  const rowOf = (kind, sfx) => (kind === 'lego' ? legos.get(sfx) : phrases.get(`${C}:${sfx}`));

  if (verify) {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${C}.plan.json`, 'utf8'));
    const bad = [], rows = [];
    for (const r of plan.rows) {
      const p = r.kind === 'lego' ? legos.get(r.id) : phrases.get(r.id);
      if (!p) { bad.push(`${r.id} missing`); continue; }
      if (p.target_text !== r.target) bad.push(`${r.id} target '${p.target_text}'`);
      if (p.known_text !== r.newKnown) bad.push(`${r.id} known '${p.known_text}'`);
      for (const [k, v] of Object.entries(r.audio)) if ((p[`${k}_audio_id`] || null) !== v) bad.push(`${r.id} ${k} clip ${p[`${k}_audio_id`]} (was ${v})`);
      if ((p.presentation_audio_id || null) !== (r.presentation || null)) bad.push(`${r.id} presentation ${p.presentation_audio_id} (was ${r.presentation})`);
      rows.push({ id: r.id, kind: r.kind, n: r.n, target: p.target_text, known: p.known_text, clips: audio(p) });
    }
    const v = { course: C, at: new Date().toISOString(), rows, bad };
    fs.writeFileSync(`${OUT}/${C}.verify.json`, JSON.stringify(v, null, 1));
    console.log(JSON.stringify({ rows: rows.length, bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  const chg = [], skipped = [];
  for (const [sfx, n, kind, welsh, before, proposed] of ROWS) {
    const p = rowOf(kind, sfx);
    const id = kind === 'lego' ? sfx : `${C}:${sfx}`;
    if (!p) { skipped.push({ id, n, why: 'not found live' }); continue; }
    const at = commaIndex(before, proposed);
    const why = at < 0 ? `page proposal '${proposed}' is not '${before}' plus one comma`
      : loose(p.known_text) === loose(proposed) ? 'already done: live English already has the comma'
      : loose(p.target_text) !== loose(welsh) ? `live Welsh '${p.target_text}' is not the page's '${welsh}'`
      : loose(p.known_text) !== loose(before) ? `live English '${p.known_text}' is not the page's '${before}'`
      : null;
    if (why) { skipped.push({ id, n, target: p.target_text, known: p.known_text, why }); continue; }
    const nk = p.known_text.slice(0, at) + ',' + p.known_text.slice(at);
    if (loose(nk) !== loose(proposed)) throw new Error(`${id}: built '${nk}', page says '${proposed}'`);
    chg.push({ kind, id, n, known: p.known_text, target: p.target_text, newKnown: nk, newTarget: null, audio: audio(p), presentation: p.presentation_audio_id || null });
  }
  const ids = new Set();
  for (const c of chg) for (const k of ['known', 'target1', 'target2']) if (c.audio[k]) ids.add(c.audio[k]);
  const { found, unknown } = await probeClips([...ids], [C, OTHER]);
  for (const id of unknown) found.set(id, { id, course_code: '(another course)', text: '' });
  const other = await getJson(`${BASE}/api/production/${OTHER}/seeds?status=all`);
  const plan = buildOps(C, data, chg, found, clipRefs([{ ...data, courseCode: C }, { ...other, courseCode: OTHER }]));
  for (const op of plan.ops) {
    if (!/^(lego|phrase)\.update$/.test(op.op)) continue;
    for (const k of ['known', 'target1', 'target2']) op.set[`${k}_audio_id`] = op.expect[`${k}_audio_id`];
    if ('target_text' in op.set) throw new Error(`${op.lego_id || op.phrase_id}: plan would set target_text`);
  }
  const held = new Set(plan.holds.map((h) => h.id));
  const rows = chg.filter((c) => !held.has(c.id));
  fs.writeFileSync(`${OUT}/${C}.plan.json`, JSON.stringify({ rows, skipped, holds: plan.holds, unknownClips: unknown, ops: plan.ops }, null, 1));
  if (plan.ops.length > 100) throw new Error(`${plan.ops.length} ops, over the door's 100`);
  if (apply && (plan.holds.length || unknown.length)) throw new Error(`refusing to apply with ${plan.holds.length} holds, ${unknown.length} unknown clips`);
  // GUARD: preview the tile effect first; any re-tile, or a gloss change touching anything but English, refuses.
  const pre = await post({ ops: plan.ops, apply: false, previewTiles: true });
  const refresh = (pre.results || []).filter((x) => x.op === 'tiles.refresh' && (x.rewritten || []).length);
  const gloss = (pre.results || []).find((x) => x.op === 'tiles.gloss') || {};
  const strip = (d) => JSON.stringify(d, (k, v) => (/^(en|known|known_text|gloss)$/.test(k) ? undefined : v));
  const badGloss = (gloss.rewritten || []).filter((w) => strip(w.before) !== strip(w.after)).map((w) => w.phrase_id);
  fs.writeFileSync(`${OUT}/${C}.tilepreview.json`, JSON.stringify({ refresh, gloss }, null, 1));
  console.log('tile preview:', { ok: pre.ok, error: pre.error, refreshRewrites: refresh.length, glossRewritten: (gloss.rewritten || []).length, nonEnglishGlossChanges: badGloss });
  if (!pre.ok || refresh.length || badGloss.length) throw new Error('STOP: tiles/links would change beyond the English gloss');
  const r = apply ? await post({ ops: plan.ops, apply: true }) : pre;
  const lost = r.results ? linksKept(r.results) : null;
  if (lost && lost.length) console.error('LINKS LOST', lost);
  const tiles = (r.results || []).find((x) => x.op === 'tiles.refresh') || {};
  fs.writeFileSync(`${OUT}/${C}.${apply ? 'applied' : 'dryrun'}.json`, JSON.stringify({ linksLost: lost, skipped, holds: plan.holds, response: r }, null, 1));
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: plan.ops.length,
    rows: rows.length, relabels: plan.relabelCount, relinks: plan.relinkCount, holds: plan.holds, skipped, unknownClips: unknown, linksLost: lost,
    tileRefresh: { skipped: tiles.skipped, considered: tiles.considered, rewritten: (tiles.rewritten || []).length, needs_a_person: tiles.needs_a_person } }, null, 1));
  for (const c of rows) console.log(' ', c.id.replace(`${C}:`, ''), `#${c.n}`, JSON.stringify(c.target), '|', JSON.stringify(c.known), '→', JSON.stringify(c.newKnown));
})().catch((e) => { console.error(e.message); process.exit(1); });
