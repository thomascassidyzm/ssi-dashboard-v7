#!/usr/bin/env node
'use strict';
// Aran's answer on S1151L02 (8 Dec 2026, Y), cs #485·AR round 2. The LEGO 'fyddai’n digwydd' becomes the radical
// 'byddai’n digwydd' (standalone LEGOs unmutated), and every line that carries it changes the same way: the seed,
// the LEGO + its components[], component row C01, B01–B04 and U01–U06. The three flagged lines (B02–B04 on review
// page d/9efdfe1c) also gain "be’" / 'what' at the front. Pattern: tools/course-optimization/north-ty-bwyta-apply-490.cjs.
// One edit-batch through Popty's door; the text-change trigger nulls the slots whose words changed, so the old takes
// become orphans on the computed re-record cards. No clip relabelled, rendered or deleted. No LEGO intro exists
// (GET …/presentation/S1151L02 -> exists:false), so none to change.
//
// STOP RULE: every row is read live and must equal the text below; the op `expect` also pins clip ids / old tiles.
//   node byddai.cjs | --apply | --verify      (files: cym_nv2_for_eng.byddai.{plan,dryrun,applied,verify}.json)
const fs = require('fs');
const path = require('path');
const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-watson-aran-rulings-1208';
const C = 'cym_nv2_for_eng';
const OUT = path.dirname(__filename);
const apply = process.argv.includes('--apply'), verify = process.argv.includes('--verify');
const F = 'fyddai’n', B = 'byddai’n';

const LEGO = { lego_id: 'S1151L02',
  before: { target_text: `${F} digwydd`, components: [{ known: 'would', target: F }, { known: 'happen', target: 'digwydd' }] },
  after: { target_text: `${B} digwydd`, components: [{ known: 'would', target: B }, { known: 'happen', target: 'digwydd' }] } };
const SEED = { seed_number: 1151, before: `dim hynna o’n i’n gobeithio ${F} digwydd`, after: `dim hynna o’n i’n gobeithio ${B} digwydd` };
// [suffix, live Welsh, live English, new English (null = same), add leading "be’" ghost tile]
const ROWS = [
  ['B01', `${F} digwydd heno`, 'would happen tonight', null, false],
  ['B02', `oeddan ni’n gobeithio ${F} digwydd`, 'we hoped would happen', 'what we hoped would happen', true],
  ['B03', `ddudodd o ${F} digwydd wythnos nesa’`, 'he said would happen next week', 'what he said would happen next week', true],
  ['B04', `o’n i’n meddwl ${F} digwydd heddiw`, 'I thought would happen today', 'what I thought would happen today', true],
  ['C01', F, 'would', null, false],
  ['U01', `dim hynna o’n i’n meddwl ${F} digwydd`, 'that wasn’t what I thought would happen', null, false],
  ['U02', `dim hynna ddudodd hi ${F} digwydd`, 'that wasn’t what she said would happen', null, false],
  ['U03', `dim hynna oeddan ni’n gobeithio ${F} digwydd neithiwr`, 'that wasn’t what we hoped would happen last night', null, false],
  ['U04', `dw i’n synnu achos dim hynna ddudodd o ${F} digwydd`, 'I’m surprised because that wasn’t what he said would happen', null, false],
  ['U05', `dim hynna ddudest ti ${F} digwydd ond dydy hi ddim yn broblem`, 'that wasn’t what you said would happen but it’s not a problem', null, false],
  ['U06', `diolch yn fawr, ond dim hynna o’n i’n meddwl ${F} digwydd`, 'thank you, but that wasn’t what I thought would happen', null, false],
];

const hdr = { 'x-agent-id': AGENT };
async function getJson(url) {
  const r = await fetch(url, { headers: hdr, signal: AbortSignal.timeout(300000) });
  const j = await r.json(); if (!r.ok) throw new Error(`HTTP ${r.status} ${JSON.stringify(j).slice(0, 200)}`); return j;
}
const post = async (body) => (await fetch(`${BASE}/api/production/${C}/edit-batch`, { method: 'POST',
  headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) })).json();
const audio = (r) => ({ known: r.known_audio_id || null, target1: r.target1_audio_id || null, target2: r.target2_audio_id || null });
const write = (n, o) => fs.writeFileSync(`${OUT}/${C}.byddai.${n}.json`, JSON.stringify(o, null, 1));
const join = (dec) => dec.map((t) => t.target).join('');
// New tiles: same tiles with fyddai’n -> byddai’n; flagged rows get a leading ghost "be’" (the course's 230-row
// convention for be’, unlinked) and the old first tile gains its leading space.
function newTiles(dec, addBe) {
  const out = dec.map((t) => ({ ...t, target: t.target.split(F).join(B) }));
  if (!addBe) return out;
  if (!out[0].target.startsWith(' ')) out[0] = { ...out[0], target: ` ${out[0].target}` };
  return [{ known: '', legoId: null, target: 'be’', isGhost: true }, ...out];
}

(async () => {
  const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`);
  const phr = new Map(); let lego = null, seed = null;
  for (const s of data.seeds) {
    if (s.seed_number === SEED.seed_number) seed = s;
    for (const l of s.legos || []) { if (l.lego_id === LEGO.lego_id) lego = l; for (const p of l.basket_phrases || []) phr.set(p.id, p); }
  }
  if (verify) {
    const plan = JSON.parse(fs.readFileSync(`${OUT}/${C}.byddai.plan.json`, 'utf8'));
    const bad = [], rows = [];
    if (lego.target_text !== LEGO.after.target_text) bad.push(`LEGO '${lego.target_text}'`);
    if (JSON.stringify(lego.components) !== JSON.stringify(LEGO.after.components)) bad.push(`LEGO components ${JSON.stringify(lego.components)}`);
    const st = seed.target_text || seed.target; if (st !== SEED.after) bad.push(`seed '${st}'`);
    for (const r of plan.rows) {
      const p = phr.get(r.id); if (!p) { bad.push(`${r.id} missing`); continue; }
      if (p.target_text !== r.newTarget) bad.push(`${r.id} target '${p.target_text}'`);
      if (p.known_text !== r.newKnown) bad.push(`${r.id} known '${p.known_text}'`);
      if (join(p.decomposition || []) !== p.target_text) bad.push(`${r.id} tiles spell '${join(p.decomposition || [])}'`);
      const a = audio(p);
      if (r.newKnown === r.known && a.known !== r.audio.known) bad.push(`${r.id} known clip moved`);
      rows.push({ id: r.id, target: p.target_text, known: p.known_text, clipsBefore: r.audio, clipsAfter: a,
        awaitingTake: Object.keys(a).filter((k) => r.audio[k] && !a[k]), tilesAfter: p.decomposition });
    }
    const seedClips = { known: seed.known_audio_id || null, target1: seed.target1_audio_id || null, target2: seed.target2_audio_id || null };
    const legoClips = audio(lego);
    write('verify', { at: new Date().toISOString(), lego: { target: lego.target_text, components: lego.components, clipsBefore: plan.legoClips, clipsAfter: legoClips },
      seed: { target: st, clipsBefore: plan.seedClips, clipsAfter: seedClips }, rows, bad });
    console.log(JSON.stringify({ lego: [lego.target_text, plan.legoClips, legoClips], seed: [st, plan.seedClips, seedClips], rows: rows.map((r) => [r.id.split(':')[1], r.awaitingTake]), bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }
  const skipped = [], rows = [];
  const ops = [
    { op: 'seed.update', seed_number: SEED.seed_number, set: { target_text: SEED.after }, expect: { target_text: SEED.before } },
    { op: 'lego.update', lego_id: LEGO.lego_id, set: LEGO.after, expect: LEGO.before },
  ];
  const st = seed && (seed.target_text || seed.target);
  if (st !== SEED.before) skipped.push({ id: 'seed', why: `live '${st}'` });
  if (!lego || lego.target_text !== LEGO.before.target_text) skipped.push({ id: 'lego', why: `live '${lego && lego.target_text}'` });
  for (const [sfx, cy, en, nen, addBe] of ROWS) {
    const id = `${C}:S1151L02${sfx}`, p = phr.get(id);
    if (!p || p.target_text !== cy || p.known_text !== en) { skipped.push({ id, why: p ? `live '${p.target_text}' / '${p.known_text}'` : 'not found' }); continue; }
    const ncy = (addBe ? 'be’ ' : '') + cy.split(F).join(B);
    const dec = newTiles(p.decomposition || [], addBe);
    if (join(dec) !== ncy) { skipped.push({ id, why: `new tiles spell '${join(dec)}' not '${ncy}'` }); continue; }
    const set = { target_text: ncy, decomposition: dec }; if (nen) set.known_text = nen;
    ops.push({ op: 'phrase.update', phrase_id: id, set,
      expect: { target_text: cy, known_text: en, decomposition: p.decomposition, known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id, target2_audio_id: p.target2_audio_id } });
    rows.push({ id, target: cy, known: en, newTarget: ncy, newKnown: nen || en, audio: audio(p), tilesBefore: p.decomposition, tilesAfter: dec });
  }
  if (skipped.length) { write('plan', { rows, skipped, ops }); console.log('STOP', JSON.stringify(skipped, null, 1)); process.exit(3); }
  write('plan', { rows, ops, legoClips: audio(lego), seedClips: { known: seed.known_audio_id || null, target1: seed.target1_audio_id || null, target2: seed.target2_audio_id || null } });
  const r = await post({ ops, apply, previewTiles: !apply });
  write(apply ? 'applied' : 'dryrun', { response: r });
  console.log(JSON.stringify({ ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: ops.length }, null, 1));
  for (const c of rows) console.log(' ', c.id.split(':')[1], JSON.stringify(c.target), '->', JSON.stringify(c.newTarget), '|', JSON.stringify(c.known), '->', JSON.stringify(c.newKnown));
})().catch((e) => { console.error(e.message); process.exit(1); });
