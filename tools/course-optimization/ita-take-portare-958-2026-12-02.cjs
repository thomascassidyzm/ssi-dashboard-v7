#!/usr/bin/env node
// tools/course-optimization/ita-take-portare-958-2026-12-02.cjs — cs #958: ita_for_eng "to take" = portare only when the
// phrase is clearly about taking something somewhere; prendere keeps plain taking (Kai, 2 Dec 2026 ~13:09Z, audit Q20).
// A copy of ita-family6-p1-460-2026-12-01.cjs (same reword/move machinery, same live expect-guard); the per-row judgement
// is ops/ita-for-eng-take-portare/plan.json. CS_CONV (optional env) carries the caller's conversation for the render approval.
//
//   move   → phrase.insert under the later LEGO (same texts, same clips, next free U/B label) + phrase.delete of the old row
//   reword → phrase.update of the texts (expect = the text planned from) + audio.link of every slot whose words changed,
//            IN THE SAME TRANSACTION, so no slot is ever silent. Clips come from POST /api/audio/render (library first;
//            a miss renders once in the course's cast voice) BEFORE the batch; a refused render holds its row.
// Every row is re-read live first: text, LEGO and seed must equal the plan's FROM, or the row is HELD and listed.
//
//   node tools/course-optimization/ita-family6-p1-460-2026-12-01.cjs <fresh seeds.json> <plan.json> <outdir>   # quote + batch dry run
//   RENDER=1 node …        # also makes the clips (library first, then render)
//   RENDER=1 APPLY_CONFIRM=1 node …   # and applies the batch; writes the undo next to the plan
const fs = require('fs');
const path = require('path');
const COURSE = 'ita_for_eng';
const AGENT = 'kai-958';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const COPY = ['phrase_role', 'introduce', 'status', 'register', 'difficulty', 'connected_lego_ids', 'target_text_roman', 'metadata',
  'known_gloss_segments', 'word_count', 'lego_count', 'target_syllable_count', 'known_audio_id', 'target1_audio_id', 'target2_audio_id'];
const sid = (id) => String(id).split(':').pop();
const norm = (s) => String(s || '').toLowerCase().replace(/’/g, "'").replace(/[.,!?;:"«»]+/g, ' ').replace(/\s+/g, ' ').trim();
function legoPosition(known, legoKnown) { const k = norm(known), l = norm(legoKnown); if (k === l || k.startsWith(l + ' ')) return 'start'; if (k.endsWith(' ' + l)) return 'end'; return 'middle'; }

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, ...(process.env.CS_CONV ? { 'x-cs-conv': process.env.CS_CONV } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

function index(api) {
  const legos = [], P = new Map(), L = new Map();
  for (const s of api.seeds) for (const l of s.legos || []) { legos.push(l); L.set(l.lego_id, l); for (const p of l.basket_phrases || []) P.set(sid(p.id), p); }
  return { legos, P, L };
}

/** Pure: the ops for the moves and the text edits, the holds, and the clip slots each reword needs. */
function plan(api, rows, clips = {}, dz = require('../../services/phrase-decomposer.cjs')) {
  const { legos, P, L } = index(api);
  const ops = [], held = [], notes = [], need = [];
  const nextN = new Map(), nextPos = new Map();
  for (const r of rows) {
    if (['none', 'defer', 'fixed455'].includes(r.action)) continue;
    const p = P.get(r.id);
    if (!p) { held.push({ id: r.id, why: 'row gone from live' }); continue; }
    if (p.known_text !== r.from[0] || p.target_text !== r.from[1]) { held.push({ id: r.id, why: `live text drifted: ${p.known_text} | ${p.target_text}` }); continue; }
    if (sid(p.id).slice(0, 8) !== r.id.slice(0, 8)) { held.push({ id: r.id, why: 'LEGO drifted' }); continue; }
    if (r.action === 'move') {
      const to = L.get(r.to);
      if (!to || !to.is_new) { held.push({ id: r.id, why: `${r.to} missing or not new` }); continue; }
      const kind = p.phrase_role === 'build' ? 'B' : 'U';
      const basket = (to.basket_phrases || []);
      const key = `${r.to}${kind}`;
      if (!nextN.has(key)) nextN.set(key, Math.max(0, ...basket.filter((q) => sid(q.id).startsWith(key)).map((q) => Number(sid(q.id).slice(9)))) + 1);
      if (!nextPos.has(r.to)) nextPos.set(r.to, Math.max(0, ...basket.map((q) => q.position || 0)) + 1);
      const newId = `${key}${String(nextN.get(key)).padStart(2, '0')}`; nextN.set(key, nextN.get(key) + 1);
      const vocab = legos.filter((l) => l.seed_number <= to.seed_number).map((l) => ({ lego_id: l.lego_id, target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number }));
      const dec = dz.decomposeAnchored(p.target_text, vocab, { lego_id: to.lego_id, target_text: to.target_text, known_text: to.known_text }, COURSE);
      const row = { id: `${COURSE}:${newId}`, course_code: COURSE, seed_number: to.seed_number, lego_index: to.lego_index,
        known_text: p.known_text, target_text: p.target_text, position: nextPos.get(r.to), lego_position: legoPosition(p.known_text, to.known_text) };
      nextPos.set(r.to, nextPos.get(r.to) + 1);
      for (const c of COPY) if (p[c] !== undefined) row[c] = p[c];
      if (dec && dec.kind !== 'error' && dec.blocks) row.decomposition = dec.blocks;
      ops.push({ op: 'phrase.insert', row });
      ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text } });
      notes.push({ id: r.id, action: 'moved', newId, to: r.to, known: p.known_text, target: p.target_text,
        clips: { known: p.known_audio_id, target1: p.target1_audio_id, target2: p.target2_audio_id } });
      continue;
    }
    // reword
    const [k, t] = r.new;
    const lego = L.get(sid(p.id).slice(0, 8));
    const slots = [];
    if (t !== p.target_text) slots.push(['target1', t], ['target2', t]);
    if (k !== p.known_text) slots.push(['known', k]);
    for (const [slot, text] of slots) need.push({ id: r.id, slot, text });
    const missing = slots.filter(([slot]) => !(clips[r.id] && clips[r.id][slot]));
    if (missing.length && Object.keys(clips).length) { held.push({ id: r.id, why: `no clip for ${missing.map((m) => m[0]).join(', ')}` }); continue; }
    const vocab = legos.filter((l) => l.seed_number <= lego.seed_number).map((l) => ({ lego_id: l.lego_id, target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number }));
    const dec = dz.decomposeAnchored(t, vocab, { lego_id: lego.lego_id, target_text: lego.target_text, known_text: lego.known_text }, COURSE);
    const set = { known_text: k, target_text: t, word_count: t.length, lego_position: legoPosition(k, lego.known_text) };
    if (dec && dec.kind !== 'error' && dec.blocks) set.decomposition = dec.blocks;
    ops.push({ op: 'phrase.update', phrase_id: p.id, set, expect: { known_text: p.known_text, target_text: p.target_text } });
    // the text-change trigger clears the clips of a side whose words change; link the new ones in the same transaction
    for (const [slot] of slots) if (clips[r.id] && clips[r.id][slot]) ops.push({ op: 'audio.link', target: 'phrase', phrase_id: p.id, slot, audio_id: clips[r.id][slot] });
    notes.push({ id: r.id, action: 'reworded', lego: lego.lego_id, from: r.from, known: k, target: t,
      clips: { known: (clips[r.id] || {}).known || p.known_audio_id, target1: (clips[r.id] || {}).target1, target2: (clips[r.id] || {}).target2 } });
  }
  return { ops, held, notes, need };
}

async function main() {
  const [seedsFile, planFile, outDir] = process.argv.slice(2);
  if (!outDir) throw new Error('usage: <fresh seeds.json> <plan.json> <outdir>');
  const api = JSON.parse(fs.readFileSync(seedsFile, 'utf8'));
  const rows = JSON.parse(fs.readFileSync(planFile, 'utf8'));
  const clipsFile = path.join(outDir, 'clips.json');
  const clips = fs.existsSync(clipsFile) ? JSON.parse(fs.readFileSync(clipsFile, 'utf8')) : {};
  const first = plan(api, rows, {});
  // GENDER FIRST (cs #460 pilot, 1 Dec): the route's gender prep asks a model for a female reading of any new text and
  // wrote "era sicura…" for a THIRD-person "he was sure" row, so target1 spoke the untaught feminine. Before any render,
  // every new target text gets a stored "no variant" row (expanded_f/m null → spoken as written), except the rows whose
  // gendered word really is the speaker (SPEAKER_GENDER), whose existing/ensured reading is kept.
  const SPEAKER_GENDER = new Set();
  const gops = [];
  for (const t of [...new Set(first.need.filter((n) => n.slot !== 'known' && !SPEAKER_GENDER.has(n.id)).map((n) => n.text))]) {
    const r = await fetch(`${POPTY}/api/production/${COURSE}/gender-expansions?text=${encodeURIComponent(t)}`, { headers: { 'x-agent-id': AGENT } }).then((x) => x.json());
    const row = (r.rows || [])[0];
    if (!row) gops.push({ op: 'gender.insert', row: { course_code: COURSE, original_text: t, language: 'ita', expanded_f: null, expanded_m: null, text_side: 'target', processed_at: new Date().toISOString() } });
    else if (row.expanded_f || row.expanded_m) gops.push({ op: 'gender.update', id: row.id, set: { expanded_f: null, expanded_m: null } });
  }
  if (gops.length) {
    const gd = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: gops });
    console.log(`gender rows: ${gops.length} ops, dry run ${gd.status} ${gd.body.error || ''}`);
    if (gd.status !== 200) return;
    if (process.env.RENDER === '1') {
      const ga = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: gops, apply: true });
      fs.writeFileSync(path.join(outDir, `gender-applied-${ga.body.event_id || 'failed'}.json`), JSON.stringify({ ops: gops, response: ga.body }, null, 1));
      console.log(`gender rows APPLIED ${ga.status} event ${ga.body.event_id}`);
      if (ga.status !== 200) return;
    }
  }
  // quote: dry-run every slot (library first); with RENDER=1 make it for real
  let would = 0; const refused = [];
  for (const n of first.need) {
    if (clips[n.id] && clips[n.id][n.slot]) continue;
    const body = { courseCode: COURSE, role: n.slot, text: n.text, purpose: `cs #958 take/portare (Kai Q20 2 Dec 13:09Z) reword ${n.id} ${n.slot}`, approval: 'kai:2026-12-02:Kai ruling 2 Dec 13:09Z, ita_for_eng take/portare, audit d/db923b9c Q20', dryRun: process.env.RENDER !== '1' };
    const res = await post(`${POPTY}/api/audio/render`, body);
    if (res.status !== 200 || !res.body.ok) { refused.push({ ...n, status: res.status, code: res.body.code, error: res.body.error }); continue; }
    would += res.body.wouldSpendChars || res.body.charsSpent || 0;
    // a target clip whose spoken words differ from the row text is not linked (except a real speaker-gender reading)
    if (res.body.audioId && n.slot !== 'known' && !SPEAKER_GENDER.has(n.id) && res.body.renderText && res.body.renderText !== n.text) { refused.push({ ...n, code: 'SPOKEN_DIFFERS', spoken: res.body.renderText, audioId: res.body.audioId }); continue; }
    if (res.body.audioId) { clips[n.id] = clips[n.id] || {}; clips[n.id][n.slot] = res.body.audioId; clips[n.id][`${n.slot}_spoken`] = res.body.renderText || n.text; clips[n.id][`${n.slot}_source`] = res.body.source; clips[n.id][`${n.slot}_chars`] = res.body.charsSpent || 0; }
    console.log(`  ${n.id} ${n.slot} ${res.body.source} ${res.body.wouldSpendChars || res.body.charsSpent || 0} "${n.text}"`);
  }
  console.log(`${first.need.length} slots, ${process.env.RENDER === '1' ? 'spent' : 'would spend'} ${would} chars, ${refused.length} refused`);
  for (const r of refused) console.log('  REFUSED', JSON.stringify(r));
  if (process.env.RENDER === '1') fs.writeFileSync(clipsFile, JSON.stringify(clips, null, 1));
  const p = plan(api, rows, process.env.RENDER === '1' ? clips : {});
  for (const h of p.held) console.log('  HELD', h.id, h.why);
  fs.writeFileSync(path.join(outDir, 'batch-ops.json'), JSON.stringify(p.ops, null, 1));
  const dry = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: p.ops });
  console.log(`batch dry run ${dry.status} ${dry.body.error || ''} ${dry.body.code || ''} (${p.ops.length} ops)`);
  if (dry.status !== 200 || process.env.APPLY_CONFIRM !== '1' || process.env.RENDER !== '1') return;
  const ap = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: p.ops, apply: true });
  fs.writeFileSync(path.join(outDir, `applied-${ap.body.event_id || 'failed'}.json`), JSON.stringify({ status: ap.status, notes: p.notes, held: p.held, response: ap.body }, null, 1));
  console.log(`APPLIED ${ap.status} event ${ap.body.event_id} undo ${ap.body.undo_file || '(in applied file)'} ${ap.body.error || ''}`);
}
if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { plan };
