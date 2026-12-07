#!/usr/bin/env node
'use strict';
// Deborah's punctuation-only comma rulings, Welsh v2 North + South (7 Dec 2026): a comma after an opening
// "dim diolch" / "no thank you", cs #532, copy of ops/deborah-commas-1207-pm (#526), itself a copy of
// ops/deborah-commas-1207-followup (#330) after ops/deborah-commas-1207 (#321). Punctuation is her call (Aran,
// 2 Dec). TEXT-ONLY, EVERY CLIP STAYS: the #504/#838 relabel-then-row method (welsh-question-marks-apply.cjs
// buildOps): each linked clip of the course is relabelled first (audio.update), then the row, which also SETS its
// own current clip ids; clips owned by another course are re-linked. Model: ops/intro-unmutated-legos-2/ymhen-1159.cjs.
//
// STOP RULE: each row is read live; a comma goes in only after its anchor, which must occur exactly once with no comma
// already there, and the live text must equal Deborah's quoted form minus the comma (apostrophes compared loosely,
// written back exactly as live; a trailing '…' in her quote is a prefix match). Anything else is SKIPPED and listed.
//
//   node commas.cjs --course <code>            dry run: writes <code>.dryrun.json + <code>.plan.json
//   node commas.cjs --course <code> --apply    applies, writes <code>.applied.json (undo_file named inside)
//   node commas.cjs --course <code> --verify   re-reads live: text and the same clip ids per slot
//   add --only <S-code> to any of these to run one row alone
const fs = require('fs');
const path = require('path');
const { buildOps, clipRefs, probeClips, linksKept } = require('../../tools/course-optimization/welsh-question-marks-apply.cjs');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-watson-dim-diolch-1207';
const OUT = path.dirname(__filename);
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const C = arg('--course');
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');
// --only <S-code>: one row alone (a row added after its course was applied); files get the S-code in their name.
const ONLY = arg('--only');
const PFX = ONLY ? `${C}.${ONLY}` : C;

// [S-code, proofreading #, Welsh anchor (comma after it; '^wrth gwrs' = comma BEFORE final 'wrth gwrs'),
//  English anchor (null = English unchanged), Deborah's quoted Welsh with comma (null = rule-only row)]
const ROWS = {
  // Rows found live on phrase-proof with /(^|, )dim diolch [^,]/ (7 Dec 2026); rule-only rows. English null = it
  // already has 'no thank you,' (never double a comma).
  cym_nv2_for_eng: [
    ['S1173L01B01', 4005, 'dim diolch', 'no thank you', null],
    ['S1173L01B04', 4008, 'dim diolch', 'no thank you', null],
    ['S1173L01U01', 4009, 'dim diolch', 'no thank you', null],
    ['S1173L01U02', 4010, 'dim diolch', 'no thank you', null],
    ['S1173L01U03', 4011, 'dim diolch', 'no thank you', null],
    ['S1173L01U04', 4012, 'dim diolch', 'no thank you', null],
    ['S1173L01U06', 4014, 'dim diolch', 'no thank you', null],
    ['S1173L03U01', 4019, 'dim diolch', 'no thank you', null],
    ['S1173L04U06', 4035, 'dim diolch', 'no thank you', null],
    ['S1178L02U05', 4076, 'dim diolch', 'no thank you', null],
    ['S1181L04U03', 4095, 'dim diolch', 'no thank you', null],
    ['S1192L01U01', 4255, 'dim diolch', 'no thank you', null],
    ['S1198L01U05', 4343, 'dim diolch', 'no thank you', null],
    ['S1287L02U06', 5182, 'dim diolch', 'no thank you', null],
    ['S1303L02U06', 5323, 'dim diolch', 'no thank you', null],
    ['S1323L02U07', 5524, 'dim diolch', null, null],
    ['S1371L02U08', 6118, 'dim diolch', 'no thank you', null],
    ['S1377L02U07', 6193, 'dim diolch', 'no thank you', null],
    ['S1401L02U01', 6556, 'dim diolch', 'no thank you', null],
    ['S1412L01U06', 6738, 'dim diolch', 'no thank you', null],
    ['S1416L02U07', 6833, 'dim diolch', 'no thank you', null],
    ['S1417L01U07', 6844, 'dim diolch', 'no thank you', null],
    ['S1447L01U08', 7214, 'dim diolch', 'no thank you', null],
  ],
  cym_sv2_for_eng: [
    ['S1173L01B01', 5148, 'dim diolch', 'no thank you', null],
    ['S1173L01B02', 5149, 'dim diolch', 'no thank you', null],
    ['S1173L01U02', 5152, 'dim diolch', 'no thank you', null],
    ['S1173L01U05', 5155, 'dim diolch', 'no thank you', null],
    ['S1173L01U06', 5156, 'dim diolch', 'no thank you', null],
    ['S1173L03U01', 5162, 'dim diolch', 'no thank you', null],
    ['S1173L04U06', 5179, 'dim diolch', 'no thank you', null],
    ['S1181L03U06', 5295, 'dim diolch', 'no thank you', null],
    ['S1273L02U01', 6578, 'dim diolch', 'no thank you', null],
    ['S1360L02U06', 8058, 'dim diolch', 'no thank you', null],
  ],
};
// Deborah's expected English where she quoted it (compared the same way).
const KNOWN_QUOTE = {
};

const loose = (s) => s.replace(/[’‘]/g, "'").replace(/…$/, '');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Insert a comma after `anchor` (whole words, exactly once, followed by more words, no comma already). null = refuse.
function commaAfter(t, anchor) {
  if (anchor === '^wrth gwrs') {
    const m = /^(.*\S) wrth gwrs$/u.exec(t);
    return m && !m[1].endsWith(',') ? `${m[1]}, wrth gwrs` : null;
  }
  const rx = new RegExp(`(?<!\\p{L})${esc(anchor)}(?!\\p{L})`, 'giu');
  const hits = [...t.matchAll(rx)];
  if (hits.length !== 1) return null;
  const end = hits[0].index + hits[0][0].length;
  if (!/^ \p{L}/u.test(t.slice(end))) return null;
  return t.slice(0, end) + ',' + t.slice(end);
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
  if (!ROWS[C]) throw new Error('--course cym_nv2_for_eng|cym_sv2_for_eng');
  if (ONLY && !ROWS[C].some((r) => r[0] === ONLY)) throw new Error(`--only ${ONLY}: not on the ${C} list`);
  const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`);
  const live = new Map();
  for (const s of data.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) live.set(p.id, p);

  if (verify) {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${PFX}.plan.json`, 'utf8'));
    const bad = [], rows = [];
    for (const r of plan.rows) {
      const p = live.get(r.id);
      if (!p) { bad.push(`${r.id} missing`); continue; }
      if (p.target_text !== (r.newTarget || r.target)) bad.push(`${r.id} target '${p.target_text}'`);
      if (p.known_text !== (r.newKnown || r.known)) bad.push(`${r.id} known '${p.known_text}'`);
      for (const [k, v] of Object.entries(r.audio)) if ((p[`${k}_audio_id`] || null) !== v) bad.push(`${r.id} ${k} clip ${p[`${k}_audio_id`]} (was ${v})`);
      if ((p.presentation_audio_id || null) !== (r.presentation || null)) bad.push(`${r.id} presentation ${p.presentation_audio_id} (was ${r.presentation})`);
      rows.push({ id: r.id, n: r.n, target: p.target_text, known: p.known_text, clips: audio(p) });
    }
    const v = { course: C, at: new Date().toISOString(), rows, bad };
    fs.writeFileSync(`${OUT}/${PFX}.verify.json`, JSON.stringify(v, null, 1));
    console.log(JSON.stringify({ rows: rows.length, bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  const chg = [], skipped = [];
  for (const [sfx, n, wa, ea, quote] of ROWS[C].filter((r) => !ONLY || r[0] === ONLY)) {
    const id = `${C}:${sfx}`, p = live.get(id);
    if (!p) { skipped.push({ id, n, why: 'not found live' }); continue; }
    const nt = commaAfter(p.target_text, wa);
    const nk = ea ? commaAfter(p.known_text, ea) : null;
    const why = !nt ? `Welsh '${p.target_text}': no single '${wa}' to put a comma ${wa.startsWith('^') ? 'before' : 'after'}`
      : ea && !nk ? `English '${p.known_text}': no single '${ea}' to put a comma after`
      : quote && !loose(nt).startsWith(loose(quote)) ? `live Welsh '${p.target_text}' is not Deborah's '${quote}' minus the comma`
      : quote && !quote.endsWith('…') && loose(nt) !== loose(quote) ? `live Welsh '${p.target_text}' is not Deborah's '${quote}' minus the comma`
      : KNOWN_QUOTE[sfx] && loose(nk) !== loose(KNOWN_QUOTE[sfx]) ? `live English '${p.known_text}' is not '${KNOWN_QUOTE[sfx]}' minus the comma`
      : null;
    if (why) { skipped.push({ id, n, target: p.target_text, known: p.known_text, why }); continue; }
    chg.push({ kind: 'phrase', id, n, known: p.known_text, target: p.target_text, newKnown: nk, newTarget: nt, audio: audio(p), presentation: p.presentation_audio_id || null });
  }
  const ids = new Set();
  for (const c of chg) for (const k of ['known', 'target1', 'target2']) if (c.audio[k]) ids.add(c.audio[k]);
  const { found, unknown } = await probeClips([...ids], [C, C === 'cym_nv2_for_eng' ? 'cym_sv2_for_eng' : 'cym_nv2_for_eng']);
  for (const id of unknown) found.set(id, { id, course_code: '(another course)', text: '' });
  const otherCode = C === 'cym_nv2_for_eng' ? 'cym_sv2_for_eng' : 'cym_nv2_for_eng';
  const other = await getJson(`${BASE}/api/production/${otherCode}/seeds?status=all`);
  const plan = buildOps(C, data, chg, found, clipRefs([{ ...data, courseCode: C }, { ...other, courseCode: otherCode }]));
  for (const op of plan.ops) {
    if (op.op !== 'phrase.update') continue;
    for (const k of ['known', 'target1', 'target2']) op.set[`${k}_audio_id`] = op.expect[`${k}_audio_id`];
  }
  const held = new Set(plan.holds.map((h) => h.id));
  const rows = chg.filter((c) => !held.has(c.id));
  fs.writeFileSync(`${OUT}/${PFX}.plan.json`, JSON.stringify({ rows, skipped, holds: plan.holds, unknownClips: unknown, ops: plan.ops }, null, 1));
  if (plan.ops.length > 100) throw new Error(`${plan.ops.length} ops, over the door's 100`);
  if (apply && plan.holds.length) throw new Error(`refusing to apply with ${plan.holds.length} holds`);
  const r = await post({ ops: plan.ops, apply });
  const lost = r.results ? linksKept(r.results) : null;
  if (apply && lost && lost.length) console.error('LINKS LOST on apply', lost);
  fs.writeFileSync(`${OUT}/${PFX}.${apply ? 'applied' : 'dryrun'}.json`, JSON.stringify({ linksLost: lost, skipped, holds: plan.holds, response: r }, null, 1));
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: plan.ops.length,
    rows: rows.length, relabels: plan.relabelCount, relinks: plan.relinkCount, holds: plan.holds, skipped, unknownClips: unknown, linksLost: lost }, null, 1));
  for (const c of rows) console.log(' ', c.id.split(':')[1], `#${c.n}`, JSON.stringify(c.newTarget), '|', JSON.stringify(c.newKnown || c.known));
})().catch((e) => { console.error(e.message); process.exit(1); });
