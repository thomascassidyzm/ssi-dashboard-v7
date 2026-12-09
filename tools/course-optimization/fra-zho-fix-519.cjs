#!/usr/bin/env node
'use strict';
// tools/course-optimization/fra-zho-fix-519.cjs — the fra_for_zho fix plan d/ecff94d1 (cs #519·AQ, under #494·AQ),
// AS WRITTEN, turned into a changeset for tools/changeset/apply-changeset.cjs (cs #974·AR). Kai YES 8 Dec, no refill.
//
// Reads files, writes files. Never connects to anything.
//   node tools/course-optimization/fra-zho-fix-519.cjs --plan <plan.md> --live <seeds.json> --out <x.changeset.jsonl>
//   <seeds.json> = Popty's GET /api/production/fra_for_zho/seeds, saved (the live course, read through Popty).
//
// What becomes an op (families F1–F5 tables + "F3 stray tiles"; Sub-questions and Mention only are never read):
//   change      → phrase.update {known_text?, target_text?}, expect = the plan's "now" pair (what the 7 Dec copy held).
//                 A new Chinese known the plan wrote without the old row's final 。？！ keeps that mark (the planner
//                 stripped it on 72 rows; the words are the plan's, the mark is the row's).
//   delete      → phrase.delete, expect = the plan's "now" pair.
//   move → Lyy  → phrase.insert under Lyy as a USE row (id <Lyy>Unn, next free; position after the basket; texts, clips
//                 and flags-free columns copied from the LIVE row; decomposition re-anchored on Lyy) + phrase.delete of
//                 the old row with expect = the plan's pair. HELD here (no op) unless the live row still equals the plan's
//                 pair, Lyy is a new LEGO of the same seed, and the row would not twin a row already there.
//   LEGO grow / LEGO known → lego.update, expect = the plan's "now" pair for the LEGO (the :debut row).
//   keep        → nothing.
//   stray tile  → phrase.delete, expect = the live pair (the plan names the tile only; the copy's text is not in it).
// Every held/odd row is written to <out>.prepare.json with why.
const fs = require('fs');
const path = require('path');
const changeset = require('../../services/shared/changeset.cjs');

const COURSE = 'fra_for_zho';
const COPY = ['introduce', 'status', 'register', 'difficulty', 'connected_lego_ids', 'target_text_roman', 'metadata',
  'known_gloss_segments', 'word_count', 'target_syllable_count', 'lego_count', 'known_audio_id', 'target1_audio_id', 'target2_audio_id'];
const FAMILIES = ['F1', 'F2', 'F3', 'F4', 'F5'];

const norm = (s) => String(s || '').toLowerCase().replace(/[’`]/g, "'").replace(/[.,!?;:"«»。？！，、]+/g, ' ').replace(/\s+/g, ' ').trim();
const fold = (s) => norm(s).replace(/'/g, "' ").replace(/\s+/g, ' ').split(' ').filter(Boolean);
function containsWords(hay, needle) {
  const have = {}; for (const w of fold(hay)) have[w] = (have[w] || 0) + 1;
  for (const w of fold(needle)) { if (!have[w]) return false; have[w]--; } return true;
}
const legoPosition = (text, lego) => { const t = norm(text), l = norm(lego); if (t === l || t.startsWith(l + ' ')) return 'start'; if (t.endsWith(' ' + l)) return 'end'; return 'middle'; };
const FINAL = /[。？！?!]$/;

/** The plan's rows, per family. */
function parsePlan(md) {
  const rows = [], tiles = [];
  let fam = null, inTiles = false;
  for (const line of md.split('\n')) {
    const h = /^### (F\d)(.*)$/.exec(line);
    if (/^#{1,3} /.test(line)) { fam = null; inTiles = false; }
    if (h) { if (/stray tiles/.test(h[2])) inTiles = true; else if (FAMILIES.includes(h[1])) fam = h[1]; continue; }
    if (inTiles && /^S\d{4}L\d{2}C\d+/.test(line)) { tiles.push(...line.split(',').map((s) => s.trim()).filter(Boolean)); continue; }
    if (!fam || !/^\| S\d{4}/.test(line)) continue;
    const c = line.split('|').map((s) => s.trim());
    const [, id, now, fix] = c;
    const arrow = now.indexOf(' → ');
    const row = { family: fam, id, nowKnown: now.slice(0, arrow), nowTarget: now.slice(arrow + 3), fix };
    const head = fix.split(' — ')[0];
    const set = {};
    const re = /(known|target) → (.*?)(?=; (?:known|target) →|$)/g; let m;
    while ((m = re.exec(head))) set[m[1] === 'known' ? 'known_text' : 'target_text'] = m[2].trim();
    row.set = set;
    if (/^change/.test(head)) row.kind = 'change';
    else if (/^delete/.test(head)) row.kind = 'delete';
    else if (/^keep/.test(head)) row.kind = 'keep';
    else if (/^move → (S\d{4}L\d{2})/.test(head)) { row.kind = 'move'; row.to = /^move → (S\d{4}L\d{2})/.exec(head)[1]; }
    else if (/^LEGO grow/.test(head)) row.kind = 'lego';
    else if (/^LEGO known/.test(head)) row.kind = 'lego';
    else row.kind = 'unknown';
    rows.push(row);
  }
  return { rows, tiles };
}

function build(planMd, live, dz = require('../../services/phrase-decomposer.cjs')) {
  const { rows, tiles } = parsePlan(planMd);
  const legos = [], phrases = [];
  for (const s of live.seeds) for (const l of s.legos || []) { legos.push(l); for (const p of l.basket_phrases || []) phrases.push(p); }
  const L = new Map(legos.map((l) => [l.lego_id, l]));
  const P = new Map(phrases.map((p) => [String(p.id).split(':').pop(), p]));
  const ops = [], held = [], notes = [], counts = {};
  const tally = (fam, k) => { counts[fam] = counts[fam] || {}; counts[fam][k] = (counts[fam][k] || 0) + 1; };
  const pid = (label) => `${COURSE}:${label}`;
  const expectOf = (r) => ({ known_text: r.nowKnown, target_text: r.nowTarget });
  const nextPos = new Map(), nextU = new Map();

  for (const r of rows) {
    tally(r.family, r.kind);
    if (r.kind === 'keep') continue;
    if (r.kind === 'unknown') { held.push({ ...r, why: 'fix column not understood' }); continue; }
    if (r.kind === 'lego') {
      const legoId = r.id.replace(/:debut$/, '');
      ops.push({ op: 'lego.update', lego_id: legoId, set: r.set, expect: expectOf(r), _plan: r.family });
      continue;
    }
    if (r.kind === 'delete') { ops.push({ op: 'phrase.delete', phrase_id: pid(r.id), expect: expectOf(r), _plan: r.family }); continue; }
    if (r.kind === 'change') {
      const set = { ...r.set };
      if (set.known_text && FINAL.test(r.nowKnown) && !FINAL.test(set.known_text)) {
        set.known_text += r.nowKnown.slice(-1); notes.push(`${r.id}: kept final "${r.nowKnown.slice(-1)}" on the new known`);
      }
      if (!Object.keys(set).length) { held.push({ ...r, why: 'change with no new text' }); continue; }
      ops.push({ op: 'phrase.update', phrase_id: pid(r.id), set, expect: expectOf(r), _plan: r.family });
      continue;
    }
    // move
    const p = P.get(r.id), to = L.get(r.to);
    const hold = (why, liveNow) => held.push({ ...r, live: liveNow, why });
    if (!p) { hold('row not in the live course', null); continue; }
    const liveNow = { known_text: p.known_text, target_text: p.target_text };
    if (p.known_text !== r.nowKnown || p.target_text !== r.nowTarget) { hold('live row differs from the plan (drift since the 7 Dec copy)', liveNow); continue; }
    if (!to) { hold(`${r.to} not in the live course`, liveNow); continue; }
    if (!to.is_new) { hold(`${r.to} is not a new LEGO live`, liveNow); continue; }
    if (to.seed_number !== p.seed_number) { hold(`${r.to} is in another seed`, liveNow); continue; }
    let known = r.set.known_text || p.known_text;
    if (r.set.known_text && FINAL.test(p.known_text) && !FINAL.test(known)) { known += p.known_text.slice(-1); notes.push(`${r.id}: kept final "${p.known_text.slice(-1)}" on the new known`); }
    // The plan moves a row to the LEGO that teaches its LAST word, which can be a piece of that LEGO (seed 27: "pour" of
    // "pour répondre"); its floor table counts them there. As written, so noted, not held.
    if (!containsWords(p.target_text, to.target_text)) notes.push(`${r.id}: moved under ${r.to} without its whole target "${to.target_text}" (plan as written)`);
    const basket = to.basket_phrases || [];
    if (basket.some((q) => norm(q.known_text) === norm(known) && norm(q.target_text) === norm(p.target_text))) { hold(`would twin a row already in ${r.to}`, liveNow); continue; }
    if (!nextPos.has(r.to)) {
      nextPos.set(r.to, Math.max(0, ...basket.map((q) => q.position || 0)) + 1);
      nextU.set(r.to, Math.max(0, ...basket.map((q) => String(q.id).split(':').pop()).filter((s) => /U\d+$/.test(s)).map((s) => Number(s.slice(9)))) + 1);
    }
    const newLabel = `${r.to}U${String(nextU.get(r.to)).padStart(2, '0')}`; nextU.set(r.to, nextU.get(r.to) + 1);
    const vocab = legos.filter((l) => l.seed_number <= to.seed_number).map((l) => ({ lego_id: l.lego_id, target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number }));
    let dec = null; try { dec = dz.decomposeAnchored(p.target_text, vocab, { lego_id: to.lego_id, target_text: to.target_text, known_text: to.known_text }, COURSE); } catch { dec = null; }
    const row = { id: pid(newLabel), course_code: COURSE, seed_number: to.seed_number, lego_index: to.lego_index, lego_id: to.lego_id,
      known_text: known, target_text: p.target_text, phrase_role: 'use', position: nextPos.get(r.to), lego_position: legoPosition(p.target_text, to.target_text) };
    nextPos.set(r.to, nextPos.get(r.to) + 1);
    for (const c of COPY) if (p[c] !== undefined) row[c] = p[c];
    if (known !== p.known_text) row.known_audio_id = null; // the Chinese changed: its clip no longer speaks the row
    if (dec && dec.kind !== 'error' && dec.blocks) row.decomposition = dec.blocks;
    ops.push({ op: 'phrase.insert', row, _plan: r.family });
    ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: expectOf(r), _plan: r.family });
    notes.push(`${r.id} → ${newLabel}: ${known} | ${p.target_text}`);
  }
  for (const t of tiles) {
    tally('F3 tiles', 'delete');
    const p = P.get(t);
    if (!p) { held.push({ family: 'F3 tiles', id: t, kind: 'delete', why: 'tile not in the live course (already gone?)' }); continue; }
    ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text }, _plan: 'F3 tiles' });
  }
  return { ops, held, notes, counts, tiles: tiles.length };
}

function main(argv) {
  const a = {}; for (let i = 0; i < argv.length; i += 2) a[argv[i].replace(/^--/, '')] = argv[i + 1];
  if (!a.plan || !a.live || !a.out) throw new Error('usage: fra-zho-fix-519.cjs --plan <plan.md> --live <seeds.json> --out <x.changeset.jsonl>');
  const res = build(fs.readFileSync(a.plan, 'utf8'), JSON.parse(fs.readFileSync(a.live, 'utf8')));
  // _plan is the family tag for the report; the applier ignores unknown fields only if the door does — strip it from the
  // ops and keep a parallel index instead.
  const families = res.ops.map((o) => o._plan);
  const ops = res.ops.map(({ _plan, ...o }) => o);
  changeset.write(a.out, { course: COURSE, job: '#974·AR (plan #519·AQ d/ecff94d1)', kai_go: 'Kai 8 Dec: plan d/ecff94d1 as written, no refill',
    why: 'fra_for_zho fix plan F1–F5 as written: vraiment, Chinese word order, seeds 1–30 order + stray tiles, être/quoi/facile/question, ZUT',
    source: 'plan.md (rows read from ssi_copy_20261207t033000z) + live course via Popty GET /api/production/fra_for_zho/seeds' }, ops);
  fs.writeFileSync(a.out.replace(/\.changeset\.jsonl$/, '') + '.prepare.json', JSON.stringify({ counts: res.counts, tiles_named: res.tiles, ops: ops.length, families, held: res.held, notes: res.notes }, null, 1));
  console.log(JSON.stringify({ ops: ops.length, held: res.held.length, counts: res.counts, tiles_named: res.tiles }, null, 1));
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { parsePlan, build };
