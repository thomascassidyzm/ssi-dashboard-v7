#!/usr/bin/env node
'use strict';
// Deborah’s 21 ACCEPTed rows from review page d/4624a4e1 "North: Welsh commas missing in the English" (ruled 8 Dec
// 2026 08:26Z). Copy of ops/deborah-4207-english-comma-1208 (#260·AR), extended to LEGO rows the way
// ops/intro-unmutated-legos-2/ymhen-1159.cjs does (kind 'lego', matched on lego_id, same edit-batch route).
// ENGLISH ONLY: the Welsh is a GUARD (the live Welsh must equal the page's Welsh) and target_text is never set.
// TEXT-ONLY, EVERY CLIP STAYS (#504/#838 relabel-then-row method, welsh-question-marks-apply.cjs buildOps): each
// linked clip is relabelled, then the row, which also SETS its own current clip ids. A LEGO's English change also
// refreshes the phrase tiles naming that slot (course-edit-ops, same transaction).
// NOT S0097L01: Deborah ruled it OWN ("yes, I had" adds a word) and it went to Aran.
//
// STOP RULE: each row is read live. The page's proposed English must be its "before" English plus exactly one comma;
// the live English must equal "before" (apostrophes compared loosely; the comma is inserted into the live text so its
// apostrophes are kept). Live English already equal to the proposal = skipped as already done. Anything else skipped.
//
//   node commas.cjs                dry run (tile refresh previewed): writes cym_nv2_for_eng.dryrun.json + .plan.json
//   node commas.cjs --apply        applies, writes cym_nv2_for_eng.applied.json (undo_file named inside)
//   node commas.cjs --verify       re-reads live: text and the same clip ids per slot
const fs = require('fs');
const path = require('path');
const { buildOps, clipRefs, probeClips, linksKept } = require('../../tools/course-optimization/welsh-question-marks-apply.cjs');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-watson-welsh-commas-english-1208';
const OUT = path.dirname(__filename);
const C = 'cym_nv2_for_eng';
const OTHER = 'cym_sv2_for_eng';
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');

// [S-code, page number, kind, Welsh (unchanged guard), English now, English proposed] — copied verbatim from d/4624a4e1.
const ROWS = [
  ['S1189L01', 454, 'lego', 'ia, mae hynna’n', 'yes that’s', 'yes, that’s'],
  ['S1189L01B03', 4208, 'phrase', 'diolch yn fawr, ia, mae hynna’n help mawr', 'thank you, yes that’s a big help', 'thank you, yes, that’s a big help'],
  ['S1189L01U01', 4210, 'phrase', 'ddudodd o ia, mae hynna’n garedig iawn ohonot ti', 'he said yes that’s very kind of you', 'he said yes, that’s very kind of you'],
  ['S1189L01U06', 4215, 'phrase', 'wrth gwrs, ia, mae hynna’n beth da', 'of course, yes that’s a good thing', 'of course, yes, that’s a good thing'],
  ['S1272L03U03', 5011, 'phrase', 'mae hynna’n swnio fel syniad gwych, diolch yn fawr', 'that sounds like a great idea thank you', 'that sounds like a great idea, thank you'],
  ['S1435L01', 717, 'lego', 'medran, mi fedran nhw', 'yes they could', 'yes, they could'],
  ['S1435L01B01', 7024, 'phrase', 'ond medran, mi fedran nhw', 'but yes they could', 'but yes, they could'],
  ['S1435L01B02', 7025, 'phrase', 'medran, mi fedran nhw ffeindio allan', 'yes they could find out', 'yes, they could find out'],
  ['S1435L01B03', 7026, 'phrase', 'medran, mi fedran nhw eistedd i lawr', 'yes they could sit down', 'yes, they could sit down'],
  ['S1435L01B04', 7027, 'phrase', 'ond medran, mi fedran nhw stopio am fwyd', 'but yes they could stop for food', 'but yes, they could stop for food'],
  ['S1435L01U01', 7028, 'phrase', 'fedran nhw? medran, mi fedran nhw', 'could they? yes they could', 'could they? yes, they could'],
  ['S1435L01U02', 7029, 'phrase', 'medran, mi fedran nhw ond dydyn nhw ddim angen', 'yes they could but they don’t need to', 'yes, they could but they don’t need to'],
  ['S1435L01U03', 7030, 'phrase', 'medran, mi fedran nhw achos byddan nhw’n barod', 'yes they could because they’ll be ready', 'yes, they could because they’ll be ready'],
  ['S1435L01U04', 7031, 'phrase', 'medran, mi fedran nhw arwain y ffordd flwyddyn nesa’', 'yes they could lead the way next year', 'yes, they could lead the way next year'],
  ['S1435L01U05', 7032, 'phrase', 'ond medran, mi fedran nhw ennill popeth', 'but yes they could win everything', 'but yes, they could win everything'],
  ['S1435L01U06', 7033, 'phrase', 'medran, mi fedran nhw ymweld â ni ddydd Mawrth', 'yes they could visit us on Tuesday', 'yes, they could visit us on Tuesday'],
  ['S1435L02U06', 7043, 'phrase', 'medran, mi fedran nhw ffeindio allan tasen nhw isio', 'yes they could find out if they wanted to', 'yes, they could find out if they wanted to'],
  ['S1438L01U01', 7080, 'phrase', 'medran, mi fedran nhw ond doeddan nhw ddim isio', 'yes they could but they didn’t want to', 'yes, they could but they didn’t want to'],
  ['S1450L02U04', 7254, 'phrase', 'medran, mi fedran nhw ddal y trên', 'yes they could catch the train', 'yes, they could catch the train'],
  ['S1466L02U07', 7535, 'phrase', 'medran, mi fedran nhw daflu llyfr', 'yes they could throw a book', 'yes, they could throw a book'],
  ['S1501L02U02', 8257, 'phrase', 'medran, mi fedran nhw ymddiried ynddoch chi', 'yes they could trust you', 'yes, they could trust you'],
];
if (ROWS.length !== 21 || ROWS.some((r) => r[0] === 'S0097L01')) throw new Error('ROWS must be the 21 ACCEPTed rows, never S0097L01');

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
    if (legos.has('S0097L01')) rows.push({ id: 'S0097L01', untouched: true, target: legos.get('S0097L01').target_text, known: legos.get('S0097L01').known_text });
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
  const r = await post({ ops: plan.ops, apply, previewTiles: !apply });
  const lost = r.results ? linksKept(r.results) : null;
  if (lost && lost.length) console.error('LINKS LOST', lost);
  const tiles = (r.results || []).find((x) => x.op === 'tiles.refresh') || {};
  fs.writeFileSync(`${OUT}/${C}.${apply ? 'applied' : 'dryrun'}.json`, JSON.stringify({ linksLost: lost, skipped, holds: plan.holds, response: r }, null, 1));
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: plan.ops.length,
    rows: rows.length, relabels: plan.relabelCount, relinks: plan.relinkCount, holds: plan.holds, skipped, unknownClips: unknown, linksLost: lost,
    tileRefresh: { skipped: tiles.skipped, considered: tiles.considered, rewritten: (tiles.rewritten || []).length, needs_a_person: tiles.needs_a_person } }, null, 1));
  for (const c of rows) console.log(' ', c.id.replace(`${C}:`, ''), `#${c.n}`, JSON.stringify(c.target), '|', JSON.stringify(c.known), '→', JSON.stringify(c.newKnown));
})().catch((e) => { console.error(e.message); process.exit(1); });
