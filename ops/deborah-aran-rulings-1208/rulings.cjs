#!/usr/bin/env node
'use strict';
// Aran's rulings (8 Dec 2026, review page d/9efdfe1c) on Deborah's open Welsh v2 North proof flags, cs #485·AR.
// Copy of ops/deborah-4807-comma-1208/commas.cjs, but these are WORD changes, not punctuation: no clip relabel.
// Each row goes through Popty's edit door as one phrase.update (text + tiles where the Welsh words move); the
// text-change trigger nulls the slot whose words changed, so the old take becomes an orphan and the line shows
// on that voice's computed re-record card (the #364·AO / #298·AR way). Nothing rendered, no clip deleted.
//
// STOP RULE: each row is read live and must equal the text on d/9efdfe1c exactly (the `expect` side of the op
// also pins its clip ids); anything else is SKIPPED and listed.
//
//   node rulings.cjs              dry run: writes cym_nv2_for_eng.plan.json + .dryrun.json + .tiles-before.json
//   node rulings.cjs --apply      applies, writes .applied.json (event + undo_file inside)
//   node rulings.cjs --verify     re-reads live: text, tiles, and which slots now wait for a take -> .verify.json + .tiles-after.json
const fs = require('fs');
const path = require('path');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-watson-aran-rulings-1208';
const C = 'cym_nv2_for_eng';
const OUT = path.dirname(__filename);
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');

// [S-code, proof #, live Welsh, live English, new Welsh (null = same), new English (null = same), new tiles (null = keep)]
const ROWS = [
  // ACCEPT: 'ia,' -> 'do,' (English unchanged). Row stores no tiles; left so.
  ['S1211L01U02', 4558, 'ia, ddudon nhw fod o’n beth da', 'yes, they said that it’s a good thing',
    'do, ddudon nhw fod o’n beth da', null, null],
  // ACCEPT: English gains 'that' (Welsh unchanged, Welsh takes kept; tiles unchanged).
  ['S1183L02B01', 4141, 'bo’ fi heb eu gweld nhw hyd yn hyn', 'I haven’t seen them yet',
    null, 'that I haven’t seen them yet', null],
  // ACCEPT: 'achos i ni' -> 'ar ôl i ni' / 'because' -> 'after'. First tile relinked 'achos' S0031L01 -> 'ar ôl' S0277L02.
  ['S1146L03B01', 3653, 'achos i ni drio’i drwsio fo', 'because we tried to fix it',
    'ar ôl i ni drio’i drwsio fo', 'after we tried to fix it',
    [{ known: 'after', legoId: 'S0277L02', target: 'ar ôl', isGhost: false },
     { known: 'we tried to fix it', legoId: 'S1146L03', target: ' i ni drio’i drwsio fo', isGhost: false }]],
];

const hdr = { 'x-agent-id': AGENT };
async function getJson(url) {
  const r = await fetch(url, { headers: hdr, signal: AbortSignal.timeout(300000) });
  const j = await r.json(); if (!r.ok) throw new Error(`HTTP ${r.status} ${JSON.stringify(j).slice(0, 200)}`); return j;
}
const post = async (body) => (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST',
  headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) })).json();
const tiles = (p) => (p.decomposition || []).map((d) => ({ lego: d.legoId || null, target: d.target, known: d.known }));
const audio = (r) => ({ known: r.known_audio_id || null, target1: r.target1_audio_id || null, target2: r.target2_audio_id || null });
const write = (n, o) => fs.writeFileSync(`${OUT}/${C}.${n}.json`, JSON.stringify(o, null, 1));

(async () => {
  const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`);
  const live = new Map();
  for (const s of data.seeds) for (const l of s.legos || []) for (const p of l.basket_phrases || []) live.set(p.id, p);

  if (verify) {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${C}.plan.json`, 'utf8'));
    const bad = [], rows = [], after = {};
    for (const r of plan.rows) {
      const p = live.get(r.id);
      if (!p) { bad.push(`${r.id} missing`); continue; }
      if (p.target_text !== r.newTarget) bad.push(`${r.id} target '${p.target_text}'`);
      if (p.known_text !== r.newKnown) bad.push(`${r.id} known '${p.known_text}'`);
      const a = audio(p);
      // A slot whose words did not change must keep its clip; one whose words changed waits for a new take.
      const welshSame = r.newTarget === r.target, englishSame = r.newKnown === r.known;
      for (const k of ['target1', 'target2']) if (welshSame && a[k] !== r.audio[k]) bad.push(`${r.id} ${k} clip moved`);
      if (englishSame && a.known !== r.audio.known) bad.push(`${r.id} known clip moved`);
      after[r.id] = tiles(p);
      if (r.newTiles && JSON.stringify(after[r.id].map((t) => t.lego)) !== JSON.stringify(r.newTiles.map((t) => t.legoId))) bad.push(`${r.id} tiles not as set`);
      rows.push({ id: r.id, n: r.n, target: p.target_text, known: p.known_text, clipsBefore: r.audio, clipsAfter: a,
        awaitingTake: Object.keys(a).filter((k) => r.audio[k] && !a[k]), tilesAfter: after[r.id] });
    }
    write('tiles-after', after);
    write('verify', { course: C, at: new Date().toISOString(), rows, bad });
    console.log(JSON.stringify({ rows: rows.map((r) => [r.id, r.awaitingTake]), bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  const rows = [], skipped = [], ops = [], before = {};
  for (const [sfx, n, cy, en, ncy, nen, nt] of ROWS) {
    const id = `${C}:${sfx}`, p = live.get(id);
    if (!p) { skipped.push({ id, why: 'not found live' }); continue; }
    if (p.target_text !== cy || p.known_text !== en) { skipped.push({ id, why: `live '${p.target_text}' / '${p.known_text}' is not the reviewed text` }); continue; }
    before[id] = tiles(p);
    const set = {};
    if (ncy) set.target_text = ncy;
    if (nen) set.known_text = nen;
    if (nt) set.decomposition = nt;
    ops.push({ op: 'phrase.update', phrase_id: id, set,
      expect: { target_text: cy, known_text: en, known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id } });
    rows.push({ id, n, target: cy, known: en, newTarget: ncy || cy, newKnown: nen || en, newTiles: nt, audio: audio(p), tilesBefore: before[id] });
  }
  write('tiles-before', before);
  write('plan', { rows, skipped, ops });
  const r = await post({ ops, apply });
  write(apply ? 'applied' : 'dryrun', { skipped, response: r });
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: ops.length, skipped }, null, 1));
  for (const c of rows) console.log(' ', c.id.split(':')[1], JSON.stringify(c.newTarget), '|', JSON.stringify(c.newKnown));
})().catch((e) => { console.error(e.message); process.exit(1); });
