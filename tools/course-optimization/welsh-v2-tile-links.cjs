#!/usr/bin/env node
'use strict';
// welsh-v2-tile-links.cjs — LINK-ONLY tile clean-up for Welsh v2 (cym_nv2_for_eng, cym_sv2_for_eng), cs #316 (Aran,
// before the Wed 9 Dec launch; follow-on to #298·AR, audit ops/north-tile-links-1208/audit.md).
//
// Three faults, each fixed by rewriting ONLY the tiles' legoId (and that tile's English gloss, which follows its LEGO):
//   DEAD  — a tile names a LEGO slot that does not exist. Repointed to the live LEGO with the same Welsh. (The brief
//           named 'ond' -> S0307L03 as dead; on 2026-12-08 S0307L03 EXISTS — a re-used, never-introduced 'ond' — so the
//           live scan found 0 dead tiles in both courses. The check stays so the plan proves it.)
//   DUP   — a tile with Welsh in REPOINT_KEYS ('ond') linked to a later duplicate LEGO (North S0307L03, South S1019L01)
//           instead of the one the link rule picks (S0011L01). Only the keys named: the wider duplicate class is a
//           reported finding, not touched here.
//   PUNCT — a run of unlinked tiles spells a LEGO stored with trailing ? ! . , ('fyddet ti’n licio?'), which the old
//           matcher could not find mid-sentence (fixed in services/phrase-decomposer.cjs, same job). The run becomes one
//           linked tile; any trailing ?!., in the run stays an unlinked tile of its own.
// LINK RULE (as #298 kept): the phrase's own LEGO wins when its Welsh matches; otherwise the EARLIEST-TAUGHT live LEGO
// with identical Welsh, taught at or before the phrase's seed. No such LEGO -> LEFT, never guessed.
// Tile surfaces are never changed: the joined tile text is byte-identical before and after (asserted per phrase).
// Phrase target_text / known_text / clip ids are never in an op; every op carries expect:{decomposition} so a phrase
// changed since the read is refused, not overwritten.
//
// Reads live through Popty's read route (GET /api/production/<course>/seeds?status=all). Never writes: --changeset
// emits <course>.changeset.jsonl (services/shared/changeset.cjs), applied by tools/changeset/apply-changeset.cjs
// --agent AGENT in quiet hours through Popty's edit door.
//
//   node tools/course-optimization/welsh-v2-tile-links.cjs --course <code> [--out <dir>]               dry run (plan.json)
//   node tools/course-optimization/welsh-v2-tile-links.cjs --course <code> --out <dir> --changeset     + changeset, before.json
//   node tools/course-optimization/welsh-v2-tile-links.cjs --course <code> --out <dir> --verify        re-read live
const fs = require('fs');
const path = require('path');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'aran-watson-316-welsh-v2-tile-links';
const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng'];
const REPOINT_KEYS = new Set(['ond']);

const TRAIL = /[?!.,]+\s*$/u;
// Welsh compare key: case-, whitespace- and apostrophe-loose, trailing ?!., ignored.
const key = (s) => String(s || '').replace(/[’‘`]/g, "'").replace(TRAIL, '').replace(/\s+/g, ' ').trim().toLowerCase();
const slot = (id) => { const m = /^S(\d+)L(\d+)$/.exec(String(id || '')); return m ? [Number(m[1]), Number(m[2])] : [Infinity, Infinity]; };
const earlier = (a, b) => { const [sa, la] = slot(a), [sb, lb] = slot(b); return sa - sb || la - lb; };

/** Index live LEGOs from the seeds payload. */
function legoIndex(seedsPayload) {
  const byId = new Map(), byKey = new Map(), phrases = [];
  for (const s of seedsPayload.seeds || []) {
    for (const l of s.legos || []) {
      byId.set(l.lego_id, l);
      const k = key(l.target_text);
      if (k) { if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(l); }
      for (const p of l.basket_phrases || []) phrases.push(p);
    }
  }
  for (const list of byKey.values()) list.sort((a, b) => earlier(a.lego_id, b.lego_id));
  return { byId, byKey, phrases };
}

/** The link rule. Returns { lego } or { left: reason }. */
function chooseLego(idx, phrase, welsh) {
  const cands = idx.byKey.get(key(welsh)) || [];
  if (!cands.length) return { left: 'no live LEGO has this Welsh' };
  const own = cands.find((l) => l.lego_id === phrase.lego_id);
  if (own) return { lego: own, why: 'own LEGO' };
  const taught = cands.filter((l) => Number(l.seed_number) <= Number(phrase.seed_number));
  if (!taught.length) return { left: `only taught later (${cands.map((l) => l.lego_id).join(', ')})` };
  return { lego: taught[0], why: taught.length > 1 ? `earliest taught of ${taught.map((l) => l.lego_id).join(', ')}` : 'only live LEGO with this Welsh' };
}

/** Plan one phrase. Pure. Returns { after|null, changes:[], left:[] }. */
function planPhrase(idx, p) {
  const dec = Array.isArray(p.decomposition) ? p.decomposition : null;
  const out = { changes: [], left: [], after: null };
  if (!dec) return out;
  let blocks = dec.map((b) => ({ ...b }));
  let moved = false;

  // DEAD: tiles naming a slot that does not exist.
  for (const b of blocks) {
    if (!b || !b.legoId || idx.byId.has(b.legoId)) continue;
    const c = chooseLego(idx, p, b.target);
    if (c.left) { out.left.push({ fault: 'DEAD', tile: b.target.trim(), from: b.legoId, reason: c.left }); continue; }
    out.changes.push({ fault: 'DEAD', tile: b.target.trim(), from: b.legoId, to: c.lego.lego_id, why: c.why, gloss: [b.known || '', b.known ? c.lego.known_text : b.known || ''] });
    b.legoId = c.lego.lego_id;
    if (b.known) b.known = c.lego.known_text || '';
    moved = true;
  }

  // DUP: a named Welsh word linked to a LEGO the link rule does not pick.
  for (const b of blocks) {
    if (!b || !b.legoId || !idx.byId.has(b.legoId) || !REPOINT_KEYS.has(key(b.target))) continue;
    const c = chooseLego(idx, p, b.target);
    if (c.left || c.lego.lego_id === b.legoId) continue;
    out.changes.push({ fault: 'DUP', tile: b.target.trim(), from: b.legoId, to: c.lego.lego_id, why: c.why, gloss: [b.known || '', b.known ? c.lego.known_text : b.known || ''] });
    b.legoId = c.lego.lego_id;
    if (b.known) b.known = c.lego.known_text || '';
    moved = true;
  }

  // PUNCT: a run of unlinked tiles that spells a punctuated LEGO's Welsh. Longest run first at each start.
  const punctKeys = new Set();
  for (const [k, list] of idx.byKey) if (list.some((l) => TRAIL.test(l.target_text))) punctKeys.add(k);
  const next = [];
  for (let i = 0; i < blocks.length;) {
    let done = false;
    if (blocks[i] && !blocks[i].legoId) {
      let j = i;
      while (j < blocks.length && !blocks[j].legoId) j++;
      for (let end = j; end > i && !done; end--) {
        const run = blocks.slice(i, end).map((b) => b.target).join('');
        if (!punctKeys.has(key(run)) || !/\S/.test(run.replace(TRAIL, ''))) continue;
        const c = chooseLego(idx, p, run);
        if (c.left) { if (!/^only taught later/.test(c.left)) out.left.push({ fault: 'PUNCT', tile: run.trim(), from: null, reason: c.left }); continue; }
        const tail = (run.match(TRAIL) || [''])[0];
        const head = run.slice(0, run.length - tail.length);
        next.push({ known: c.lego.known_text || '', legoId: c.lego.lego_id, target: head, isGhost: false });
        if (tail) next.push({ known: '', legoId: null, target: tail, isGhost: true });
        out.changes.push({ fault: 'PUNCT', tile: head.trim(), from: `${end - i} unlinked tile(s)`, to: c.lego.lego_id, why: c.why });
        i = end; done = true; moved = true;
      }
    }
    if (!done) { next.push(blocks[i]); i++; }
  }
  blocks = next;
  if (!moved) return out;
  // Surface invariant: the tiles spell exactly the same text as before.
  if (blocks.map((b) => b.target).join('') !== dec.map((b) => b.target).join('')) throw new Error(`${p.id}: tile text changed`);
  out.after = blocks;
  return out;
}

function planCourse(seedsPayload) {
  const idx = legoIndex(seedsPayload);
  const rows = [], left = [], ops = [];
  let deadTilesBefore = 0;
  for (const p of idx.phrases) {
    for (const b of p.decomposition || []) if (b && b.legoId && !idx.byId.has(b.legoId)) deadTilesBefore++;
    const r = planPhrase(idx, p);
    for (const l of r.left) left.push({ id: p.id, welsh: p.target_text, ...l });
    if (!r.after) continue;
    rows.push({ id: p.id, welsh: p.target_text, changes: r.changes });
    ops.push({ op: 'phrase.update', phrase_id: p.id, set: { decomposition: r.after }, expect: { decomposition: p.decomposition } });
  }
  const phrasesBy = (f) => rows.filter((r) => r.changes.some((c) => c.fault === f)).length;
  const tilesBy = (f) => rows.reduce((n, r) => n + r.changes.filter((c) => c.fault === f).length, 0);
  return {
    rows, left, ops,
    summary: { phrases: idx.phrases.length, legos: idx.byId.size, deadTilesBefore, phrasesChanged: rows.length,
      dead: { phrases: phrasesBy('DEAD'), tiles: tilesBy('DEAD') }, dup: { phrases: phrasesBy('DUP'), tiles: tilesBy('DUP') }, punct: { phrases: phrasesBy('PUNCT'), tiles: tilesBy('PUNCT') },
      left: left.length },
  };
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
  const C = arg('--course');
  if (!COURSES.includes(C)) throw new Error(`--course ${COURSES.join('|')}`);
  const OUT = arg('--out') || path.join(__dirname, '../../ops/316-welsh-v2-tile-links');
  fs.mkdirSync(OUT, { recursive: true });
  const emit = process.argv.includes('--changeset');
  const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`);

  if (process.argv.includes('--verify')) {
    const idx = legoIndex(data);
    const before = JSON.parse(fs.readFileSync(path.join(OUT, `${C}.before.json`), 'utf8'));
    const live = new Map(idx.phrases.map((p) => [p.id, p]));
    const bad = [];
    let dead = 0;
    for (const p of idx.phrases) for (const b of p.decomposition || []) if (b && b.legoId && !idx.byId.has(b.legoId)) dead++;
    for (const [id, was] of Object.entries(before.phrases)) {
      const p = live.get(id);
      if (!p) { bad.push(`${id} missing`); continue; }
      for (const k of ['target_text', 'known_text', 'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id']) {
        if ((p[k] ?? null) !== (was[k] ?? null)) bad.push(`${id} ${k}: '${was[k]}' -> '${p[k]}'`);
      }
      if ((p.decomposition || []).map((b) => b.target).join('') !== was.tiles) bad.push(`${id} tile text changed`);
    }
    const v = { course: C, at: new Date().toISOString(), phrasesChecked: Object.keys(before.phrases).length, deadTilesNow: dead, bad };
    fs.writeFileSync(path.join(OUT, `${C}.verify.json`), JSON.stringify(v, null, 1));
    console.log(JSON.stringify(v, null, 1));
    process.exit(bad.length || dead ? 2 : 0);
  }

  const plan = planCourse(data);
  const byId = new Map(legoIndex(data).phrases.map((p) => [p.id, p]));
  const before = { course: C, at: new Date().toISOString(), phrases: {} };
  for (const r of plan.rows) {
    const p = byId.get(r.id);
    before.phrases[r.id] = { target_text: p.target_text, known_text: p.known_text, known_audio_id: p.known_audio_id ?? null,
      target1_audio_id: p.target1_audio_id ?? null, target2_audio_id: p.target2_audio_id ?? null,
      presentation_audio_id: p.presentation_audio_id ?? null, tiles: (p.decomposition || []).map((b) => b.target).join('') };
  }
  fs.writeFileSync(path.join(OUT, `${C}.plan.json`), JSON.stringify({ summary: plan.summary, rows: plan.rows, left: plan.left }, null, 1));
  console.log(JSON.stringify(plan.summary, null, 1));
  if (!emit) return;
  fs.writeFileSync(path.join(OUT, `${C}.before.json`), JSON.stringify(before, null, 1));
  const file = require('../../services/shared/changeset.cjs').write(path.join(OUT, `${C}.changeset.jsonl`),
    { course: C, job: '#316', why: 'Welsh v2 tile links: punctuated LEGOs linked + ond repointed to S0011L01; links only, no text or clips',
      source: 'live via Popty GET /seeds?status=all' }, plan.ops);
  console.log(`changeset ${file} (${plan.ops.length} ops) — apply: node tools/changeset/apply-changeset.cjs ${file} --agent ${AGENT}`);
}

module.exports = { AGENT, key, legoIndex, chooseLego, planPhrase, planCourse };
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
