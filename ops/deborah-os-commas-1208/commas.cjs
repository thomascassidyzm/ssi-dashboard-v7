#!/usr/bin/env node
'use strict';
// Deborah’s punctuation-only comma rulings, Welsh v2 North (8 Dec 2026, 19 rows: commas after os… clauses), copy of
// ops/deborah-commas-1207-pm (#526), itself after #330/#321. Punctuation is her call (Aran,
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
const AGENT = 'deborah-watson-os-commas-1208';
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
  cym_nv2_for_eng: [
    // Deborah, 8 Dec: all 19 rows of her review page /d/82c87fc2 (#525) accepted; anchors = the whole os… / if… clause
    ["S1031L01U03", 2057, "os oeddat ti isio siarad", "if you wanted to speak", "os oeddat ti isio siarad, paid ag aros"],
    ["S1049L01B04", 2273, "os ti isio", "if you want", "os ti isio, mae o fel hyn"],
    ["S1091L04U04", 2765, "os ti isio dod yn ôl mewn pryd", "if you want to come back in time", "os ti isio dod yn ôl mewn pryd, fyddai hynna’n wych"],
    ["S1092L02U04", 2775, "os dw i’n mynd i gario ymlaen", "if I’m going to keep on", "os dw i’n mynd i gario ymlaen, dw i angen gwella"],
    ["S1095L03U05", 2832, "os dw i’n mynd i fynd adre ar y bws nesa’", "if I’m going to go home on the next bus", "os dw i’n mynd i fynd adre ar y bws nesa’, dw i angen gorffen rŵan"],
    ["S1106L01U02", 2953, "os dydy o ddim yn gweithio", "if it’s not working", "os dydy o ddim yn gweithio, dan ni jesd angen newid"],
    ["S1111L03U05", 3045, "os dan ni’n trio newid ein hymennydd ni", "if we’re trying to change our brain", "os dan ni’n trio newid ein hymennydd ni, rhaid i ni ymlacio"],
    ["S1126L01U06", 3307, "os dw i angen gwella", "if I need to improve", "os dw i angen gwella, mae’r gwaith ’ma’n ddefnyddiol"],
    ["S1133L01U04", 3442, "os ti’n dod i nabod fy mrawd", "if you get to know my brother", "os ti’n dod i nabod fy mrawd, fyddai hynna’n wych"],
    ["S1136L02B04", 3480, "os ti isio", "if you want", "os ti isio, gei di ofyn iddi hi"],
    ["S1136L02U06", 3486, "os ti isio", "if you want", "os ti isio, gei di ofyn iddi hi be’ ddudodd o"],
    ["S1151L01U04", 3777, "os dim hynna ddudest ti", "if that wasn’t what you said", "os dim hynna ddudest ti, mae’n ddrwg gen i"],
    ["S1158L01U02", 3872, "os ti isio", "if you want", "os ti isio, gadewch i ni gael sgwrs nos Sadwrn"],
    ["S1405L01U06", 6628, "os oes rhaid i ni archebu", "if we have to book", "os oes rhaid i ni archebu, dw i’n mynd i ffonio chdi heno"],
    ["S1489L01U03", 7973, "os na wnei di fwyd", "if you don’t make food", "os na wnei di fwyd, byddai’n well mynd yn syth adre"],
    ["S1489L01U05", 7975, "os na wnei di fy nghoffi", "if you don’t make my coffee", "os na wnei di fy nghoffi, dw i isio fy mhres yn ôl"],
    ["S1490L01U02", 8002, "os oes rhaid i ni archebu", "if we have to book", "os oes rhaid i ni archebu, fydda i byth yn hwyr"],
    ["S1525L02U05", 8818, "os byddi di wedi medru ffeindio allan pam", "if you’ve been able to find out why", "os byddi di wedi medru ffeindio allan pam, bydda i’n galw chdi nôl heno"],
    ["S1562L01U04", 9400, "os ti isio cyrraedd yno’n ddiogel", "if you want to get there safely", "os ti isio cyrraedd yno’n ddiogel, byddai’n well stopio am saib"],
  ],
};
// Deborah's expected English where she quoted it (compared the same way).
const KNOWN_QUOTE = {
  S1031L01U03: "if you wanted to speak, don’t wait",
  S1049L01B04: "if you want, it’s like this",
  S1091L04U04: "if you want to come back in time, that would be great",
  S1092L02U04: "if I’m going to keep on, I need to improve",
  S1095L03U05: "if I’m going to go home on the next bus, I need to finish now",
  S1106L01U02: "if it’s not working, we just need to change",
  S1111L03U05: "if we’re trying to change our brain, we must relax",
  S1126L01U06: "if I need to improve, this work is useful",
  S1133L01U04: "if you get to know my brother, that would be great",
  S1136L02B04: "if you want, you can ask her",
  S1136L02U06: "if you want, you can ask her what he said",
  S1151L01U04: "if that wasn’t what you said, I’m sorry",
  S1158L01U02: "if you want, let’s have a conversation on Saturday night",
  S1405L01U06: "if we have to book, I’m going to call you tonight",
  S1489L01U03: "if you don’t make food, it would be better to go straight home",
  S1489L01U05: "if you don’t make my coffee, I want my money back",
  S1490L01U02: "if we have to book, then I will never be late",
  S1525L02U05: "if you’ve been able to find out why, I’ll call you back tonight",
  S1562L01U04: "if you want to get there safely, it would be better to stop for a rest",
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
  if (!ROWS[C]) throw new Error('--course cym_nv2_for_eng');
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
