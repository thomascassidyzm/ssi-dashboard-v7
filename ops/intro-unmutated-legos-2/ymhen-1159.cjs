#!/usr/bin/env node
'use strict';
// cym_sv2_for_eng #1159: 'mhen' -> 'ymhen' (Aran, 2026-12-02 15:20Z). The LEGO S1524L04 ("in", as in "in four
// minutes") and every in-course phrase that uses that word. A SPELLING fix: ymhen is the more correct written form
// and the spoken words do not change, so it is TEXT-ONLY and EVERY CLIP STAYS — the #504/#838 method: each linked
// clip is relabelled first (audio.update), then the row, which carries its own clip ids
// (tools/course-optimization/welsh-question-marks-apply.cjs buildOps/probeClips/linksKept).
//
// Scope: a phrase is in when a decomposition tile for this word points at S1524L04, or at S0318L04 (the old 'mhen'
// LEGO in seed 318, outside the running order) from a seed that IS in the running order. Every tile for the word
// is pointed at S1524L04 and NEVER at S0318L04 (Aran). Not touched, and listed: 'fy mhen', 'yn fy mhen',
// 'ar fy mhen fy hunan', 'ym mhen arall' (other words), seeds (seed 1524 says 'mhen' too: not in Aran's scope),
// and seeds 318-320 (outside the course). Seed 1524's sentence IS in (Aran, 2026-12-02 15:24Z): same method, clip kept.
//
//   node ymhen-1159.cjs            dry run (with tile preview), writes ymhen-1159.dryrun.json
//   node ymhen-1159.cjs --apply    after #838's night run: applies, writes ymhen-1159.applied.json
//   node ymhen-1159.cjs --verify   re-reads live: texts, the same clips linked, every tile on S1524L04
const fs = require('fs');
const path = require('path');
const { buildOps, clipRefs, probeClips, linksKept } = require('../../tools/course-optimization/welsh-question-marks-apply.cjs');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-watson-ymhen-1159';
const C = 'cym_sv2_for_eng';
const LEGO = 'S1524L04', OLD_LEGO = 'S0318L04';
const OUT = path.dirname(__filename);
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');

// The time word only: never after 'fy' (my head) or 'ym' (ym mhen arall, at the other end).
const RX = /(^|[\s"“‘])(?<!fy\s)(?<!ym\s)mhen(?![\p{L}’'])/giu;
const spell = (t) => t.replace(RX, '$1ymhen');
const isWord = (tile) => /^\s*mhen\s*$/i.test(tile.target || '');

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
  const proof = await getJson(`${BASE}/api/production/${C}/lego-proof`);
  const inCourse = new Set(proof.legos.map((l) => +l.id.slice(1, 5)));
  if (!inCourse.has(1524) || inCourse.has(318)) throw new Error('running order is not what this tool assumes (1524 in, 318 out)');
  const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`);
  const phrases = [];
  let lego = null;
  for (const s of data.seeds) for (const l of s.legos || []) {
    if (l.lego_id === LEGO) lego = l;
    for (const p of l.basket_phrases || []) phrases.push({ seed: s.seed_number, p });
  }
  if (verify) {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/ymhen-1159.plan.json`, 'utf8'));
    const live = new Map(phrases.map(({ p }) => [p.id, p]));
    const bad = [];
    if (lego.target_text !== 'ymhen') bad.push(`LEGO ${LEGO} says ${lego.target_text}`);
    for (const r of plan.rows) {
      const row = r.kind === 'lego' ? lego : r.kind === 'seed' ? data.seeds.find((s) => s.seed_number === r.id) : live.get(r.id);
      if (row.target_text !== r.newTarget) bad.push(`${r.id} text ${row.target_text}`);
      for (const [k, v] of Object.entries(r.audio)) if ((row[`${k}_audio_id`] || null) !== v) bad.push(`${r.id} ${k} clip ${row[`${k}_audio_id`]} (was ${v})`);
      if (r.kind === 'phrase') for (const t of row.decomposition || []) if (/ymhen|mhen/i.test(t.target || '') && !/fy\s|ym\s/.test(t.target) && t.legoId !== LEGO) bad.push(`${r.id} tile '${t.target}' -> ${t.legoId}`);
    }
    for (const { seed, p } of phrases) if (inCourse.has(seed)) for (const t of p.decomposition || []) if (t.legoId === OLD_LEGO) bad.push(`${p.id} (seed ${seed}, in course) tiles ${OLD_LEGO}`);
    console.log(JSON.stringify({ rows: plan.rows.length, bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  const chg = [{ kind: 'lego', id: LEGO, known: lego.known_text, target: lego.target_text, newKnown: null, newTarget: spell(lego.target_text), audio: audio(lego) }];
  const seed1524 = data.seeds.find((s) => s.seed_number === 1524);
  if (seed1524 && spell(seed1524.target_text) !== seed1524.target_text) {
    chg.push({ kind: 'seed', id: 1524, known: seed1524.known_text, target: seed1524.target_text, newKnown: null, newTarget: spell(seed1524.target_text), audio: audio(seed1524) });
  }
  const decomp = new Map(), untouched = [];
  for (const { seed, p } of phrases) {
    const tiles = p.decomposition || [];
    const hit = tiles.some((t) => isWord(t) && (t.legoId === LEGO || (t.legoId === OLD_LEGO && inCourse.has(seed))));
    const nt = spell(p.target_text);
    if (!hit) { if (/(^|[^\p{L}])mhen(?!\p{L})/iu.test(p.target_text)) untouched.push({ id: p.id, seed, inCourse: inCourse.has(seed), target: p.target_text }); continue; }
    if (nt === p.target_text) throw new Error(`${p.id}: tiled as the time word but no 'mhen' to respell in '${p.target_text}'`);
    chg.push({ kind: 'phrase', id: p.id, known: p.known_text, target: p.target_text, newKnown: null, newTarget: nt, audio: audio(p) });
    decomp.set(p.id, { before: tiles, after: tiles.map((t) => (isWord(t) ? { ...t, target: t.target.replace(/mhen/i, 'ymhen'), legoId: LEGO } : t)) });
  }
  const ids = new Set();
  for (const c of chg) for (const k of ['target1', 'target2']) if (c.audio[k]) ids.add(c.audio[k]);
  const { found, unknown } = await probeClips([...ids], [C, 'cym_nv2_for_eng']);
  for (const id of unknown) found.set(id, { id, course_code: '(another course)', text: '' });
  const other = await getJson(`${BASE}/api/production/cym_nv2_for_eng/seeds?status=all`);
  const plan = buildOps(C, data, chg, found, clipRefs([{ ...data, courseCode: C }, { ...other, courseCode: 'cym_nv2_for_eng' }]));
  // Each row also SETS its own current clip ids (#838's guard: text is written before audio columns, so the row
  // keeps its clips even if a relabel were refused), and its decomposition with the tile on S1524L04.
  for (const op of plan.ops) {
    if (!/^(seed|lego|phrase)\.update$/.test(op.op)) continue;
    for (const k of ['known', 'target1', 'target2']) op.set[`${k}_audio_id`] = op.expect[`${k}_audio_id`];
    const d = decomp.get(op.phrase_id);
    if (d) { op.set.decomposition = d.after; op.expect.decomposition = d.before; }
  }
  const held = new Set(plan.holds.map((h) => h.id));
  const rows = chg.filter((c) => !held.has(c.id));
  fs.writeFileSync(`${OUT}/ymhen-1159.plan.json`, JSON.stringify({ rows, holds: plan.holds, untouched, unknownClips: unknown, ops: plan.ops }, null, 1));
  if (plan.ops.length > 100) throw new Error(`${plan.ops.length} ops, over the door's 100`);
  const r = await post({ ops: plan.ops, apply, previewTiles: !apply });
  fs.writeFileSync(`${OUT}/ymhen-1159.${apply ? 'applied' : 'dryrun'}.json`, JSON.stringify(r, null, 1));
  const tiles = (r.results || []).find((x) => x.op === 'tiles.refresh') || {};
  const toOld = (tiles.rewritten || []).filter((p) => JSON.stringify(p.after).includes(OLD_LEGO)).map((p) => p.phrase_id);
  const lost = r.results ? linksKept(r.results) : null;
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: plan.ops.length,
    rows: rows.length, relabels: plan.relabelCount, relinks: plan.relinkCount, holds: plan.holds, untouchedCount: untouched.length,
    linksLost: lost, tileRefresh: { considered: tiles.considered, rewritten: (tiles.rewritten || []).length, pointingAtOld: toOld, needs_a_person: tiles.needs_a_person } }, null, 1));
})().catch((e) => { console.error(e.message); process.exit(1); });
