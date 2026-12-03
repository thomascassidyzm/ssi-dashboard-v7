#!/usr/bin/env node
'use strict';
// The 25 phrase follow-ups of the unmutated intros (phrase-followups-after-838.txt), held for #838's comma/caps
// window. Aran, 2026-12-03 12:14Z (ww-c51094e5): "Y — change all 25 phrase rows (19 North components, 6 South
// builds/component) to the unmutated form as you listed. They change spoken words, so they go to re-record for
// their voices; old takes stay in place until replaced."
//
// Only the HEAD word of each row changes; the rest of the row is the LIVE text byte for byte (any #838 comma or
// capital stays). One phrase.update per row, `expect` on the live text AND the live clip ids, one edit-batch per
// course, editor identity on every call. Dry run unless --apply.
//
// WHAT A PHRASE TEXT EDIT DOES TO ITS CLIPS (read from live code, 3 Dec): the DB trigger
// null_phrase_audio_on_text_change re-points each target slot to a clip THE SAME VOICE already has of the NEW words
// (audio_id_for_text_same_voice), else NULLs it. A NULL slot is what puts the line on the Re-record card
// (booth-rerecord.cjs: text_changed needs an UNRECORDED line, and a slot held by the reader's own clip counts as
// recorded). The only route that keeps the old take serving AND re-asks with NEW words is seed-text-grant.cjs,
// which is SEED-ONLY; a plain re-queue grant on a phrase clip is retired by the new take's words, which never match
// the old clip. So a row is SAFE to apply only when every linked target slot is re-pointed (the voice already read
// the new words, e.g. for the re-recorded LEGO) or was already empty. A row whose take would be NULLED is HELD:
// Aran's "old takes stay in place until replaced" cannot be met by Popty's existing phrase route.
//
//   node phrases-after-838.cjs            dry run both courses: writes phrases-after-838.<course>.dryrun.json
//   node phrases-after-838.cjs --apply    applies the SAFE rows only (re-runs the dry run first, in the same call)
//   node phrases-after-838.cjs --verify   re-reads live: text, punctuation kept, clip per slot vs the applied record
const fs = require('fs');
const path = require('path');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-watson-phrases-after-838';
const OUT = path.dirname(__filename);
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');
const forceAll = process.argv.includes('--include-nulling'); // never used without Aran's side saying so
// --course <code>: run one course only. Once a course's rows are all applied its batch would be empty, which
// edit-batch refuses ("ops" must be non-empty), aborting the run before the next course (#352: South held rows).
const onlyCourse = process.argv.includes('--course') ? process.argv[process.argv.indexOf('--course') + 1] : null;

// phrase id suffix: [old head, new head]
const LIST = {
  cym_nv2_for_eng: {
    S1046L04C01: ['wneud', 'gwneud'], S1065L03C01: ['brofi', 'profi'], S1095L02C01: ['fynd', 'mynd'],
    S1142L01C01: ['garedig', 'caredig'], S1273L03C01: ['ormod', 'gormod'], S1277L02C01: ['gyfarfod', 'cyfarfod'],
    S1369L01C01: ['rai', 'rhai'], S1414L02C01: ['botel', 'potel'], S1444L02C01: ['fwy', 'mwy'],
    S1450L02C01: ['ddal', 'dal'], S1456L03C01: ['debygol', 'tebygol'], S1478L02C01: ['galon', 'calon'],
    S1481L01C01: ['obaith', 'gobaith'], S1502L02C01: ['fynd', 'mynd'], S1509L04C01: ['wely', 'gwely'],
    S1510L03C01: ['rywle', 'rhywle'], S1528L03C01: ['gadw', 'cadw'], S1546L02C01: ['fudr', 'budr'],
    S1569L02C01: ['fodlon', 'bodlon'],
  },
  cym_sv2_for_eng: {
    S1271L02B01: ['ddod', 'dod'], S1293L04B03: ['gwrdd', 'cwrdd'], S1293L04B01: ['gwrdd', 'cwrdd'],
    S1510L03B01: ['rywle', 'rhywle'], S1510L03B03: ['rywle', 'rhywle'], S1528L03C01: ['gadw', 'cadw'],
  },
};
const SLOTS = ['target1', 'target2'];

// The head word only, and only when the text starts with it as a whole word.
const swapHead = (t, [o, n]) => {
  if (!t.startsWith(o) || /\p{L}/u.test(t.charAt(o.length))) return null;
  return n + t.slice(o.length);
};

const hdr = { 'x-agent-id': AGENT };
async function seeds(c) {
  let last;
  for (let i = 1; i <= 4; i++) {
    try {
      const r = await fetch(`${BASE}/api/production/${c}/seeds?status=all`, { headers: hdr, signal: AbortSignal.timeout(300000) });
      const j = await r.json();
      if (Array.isArray(j.seeds)) return j;
      last = `HTTP ${r.status} ${JSON.stringify(j).slice(0, 300)}`;
    } catch (e) { last = e.message; }
    console.error(`${c}: read ${i} failed: ${last}`);
    await new Promise((res) => setTimeout(res, 20000));
  }
  throw new Error(`${c}: read failed 4 times: ${last}`);
}
const post = async (c, body) => (await fetch(`${BASE}/api/production/${c}/edit-batch`, { method: 'POST',
  headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) })).json();
const clipsOf = (p) => Object.fromEntries(['known', ...SLOTS].map((k) => [k, p[`${k}_audio_id`] || null]));
const phrasesOf = (data) => new Map(data.seeds.flatMap((s) => (s.legos || []).flatMap((l) => l.basket_phrases || [])).map((p) => [p.id, p]));

// What the edit does to each target slot of one row: kept (same clip), repointed (the voice's own clip of the new
// words), nulled (take dropped), empty (nothing linked before).
function slotFate(b, a) {
  return Object.fromEntries(SLOTS.map((k) => {
    const x = b[`${k}_audio_id`] || null, y = a[`${k}_audio_id`] || null;
    return [k, !x ? (y ? 'filled' : 'empty') : !y ? 'nulled' : x === y ? 'kept' : 'repointed'];
  }));
}

async function runCourse(c) {
  const want = LIST[c];
  const live = phrasesOf(await seeds(c));
  if (verify) {
    const rec = JSON.parse(fs.readFileSync(`${OUT}/phrases-after-838.${c}.applied.json`, 'utf8'));
    const bad = [], rows = [];
    for (const r of rec.rows) {
      const p = live.get(r.id);
      const now = p ? clipsOf(p) : null;
      if (!p) { bad.push(`${r.id} missing`); continue; }
      if (r.status === 'applied') {
        if (p.target_text !== r.after) bad.push(`${r.id} text '${p.target_text}' (want '${r.after}')`);
        for (const k of Object.keys(r.clipsAfter)) if (now[k] !== r.clipsAfter[k]) bad.push(`${r.id} ${k} ${now[k]} (applied ${r.clipsAfter[k]})`);
      } else if (p.target_text !== r.before) bad.push(`${r.id} held but text now '${p.target_text}'`);
      else for (const k of Object.keys(r.clipsBefore)) if (now[k] !== r.clipsBefore[k]) bad.push(`${r.id} held but ${k} now ${now[k]}`);
      rows.push({ id: r.id, status: r.status, text: p.target_text, clips: now });
    }
    const v = { course: c, at: new Date().toISOString(), rows, bad };
    fs.writeFileSync(`${OUT}/phrases-after-838.${c}.verify.json`, JSON.stringify(v, null, 1));
    console.log(c, JSON.stringify({ rows: rows.length, bad }));
    return bad.length;
  }

  const rows = [], notOnList = [];
  for (const [sfx, pair] of Object.entries(want)) {
    const id = `${c}:${sfx}`;
    const p = live.get(id);
    if (!p) { notOnList.push({ id, why: 'not found live' }); continue; }
    const after = swapHead(p.target_text, pair);
    if (after === null) { notOnList.push({ id, why: `live text '${p.target_text}' does not start with '${pair[0]}'` }); continue; }
    rows.push({ id, role: p.phrase_role || null, before: p.target_text, after, known: p.known_text, clipsBefore: clipsOf(p) });
  }
  const opFor = (r) => ({ op: 'phrase.update', phrase_id: r.id, set: { target_text: r.after },
    expect: { target_text: r.before, ...Object.fromEntries(Object.entries(r.clipsBefore).map(([k, v]) => [`${k}_audio_id`, v])) } });

  // Dry run every row: the trigger runs inside the rolled-back transaction, so `after` shows each slot's fate.
  const dry = await post(c, { ops: rows.map(opFor), apply: false, previewTiles: true });
  fs.writeFileSync(`${OUT}/phrases-after-838.${c}.dryrun.json`, JSON.stringify({ rows, notOnList, response: dry }, null, 1));
  if (!dry.ok) throw new Error(`${c} dry run refused: ${JSON.stringify(dry.error || dry).slice(0, 400)}`);
  const byId = new Map((dry.results || []).filter((x) => x.op === 'phrase.update').map((x) => [x.before && x.before.id, x]));
  for (const r of rows) {
    const x = byId.get(r.id);
    if (!x) throw new Error(`${c} ${r.id}: no dry-run result`);
    r.fate = slotFate(x.before, x.after);
    r.clipsDry = clipsOf(x.after);
    r.safe = !Object.values(r.fate).includes('nulled');
  }
  const summary = { course: c, rows: rows.length, safe: rows.filter((r) => r.safe).length, wouldNull: rows.filter((r) => !r.safe).length, notOnList };
  console.log(JSON.stringify(summary));
  for (const r of rows) console.log(' ', r.id.split(':')[1], JSON.stringify(r.before), '->', JSON.stringify(r.after), JSON.stringify(r.fate));
  fs.writeFileSync(`${OUT}/phrases-after-838.${c}.dryrun.json`, JSON.stringify({ summary, rows, notOnList, response: dry }, null, 1));
  if (!apply) return 0;

  const go = rows.filter((r) => r.safe || forceAll);
  if (!go.length) { console.log(c, 'nothing safe to apply'); return 0; }
  const res = await post(c, { ops: go.map(opFor), apply: true });
  const got = new Map((res.results || []).filter((x) => x.op === 'phrase.update').map((x) => [x.before && x.before.id, x]));
  const out = rows.map((r) => {
    const x = got.get(r.id);
    return x ? { ...r, status: 'applied', clipsAfter: clipsOf(x.after), fate: slotFate(x.before, x.after) } : { ...r, status: 'held' };
  });
  fs.writeFileSync(`${OUT}/phrases-after-838.${c}.applied.json`, JSON.stringify({ ok: res.ok, error: res.error, event_id: res.event_id,
    undo_file: res.undo_file, rows: out, response: res }, null, 1));
  console.log(c, JSON.stringify({ ok: res.ok, error: res.error, event_id: res.event_id, undo_file: res.undo_file,
    applied: out.filter((r) => r.status === 'applied').length, held: out.filter((r) => r.status === 'held').length }));
  return res.ok ? 0 : 1;
}

(async () => {
  let fail = 0;
  if (onlyCourse && !LIST[onlyCourse]) throw new Error(`--course ${onlyCourse}: not on the list`);
  for (const c of Object.keys(LIST)) if (!onlyCourse || c === onlyCourse) fail += await runCourse(c);
  process.exit(fail ? 2 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
