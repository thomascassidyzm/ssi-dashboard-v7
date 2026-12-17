#!/usr/bin/env node
'use strict';
// tools/course-optimization/sv2-fullbuild-apply.cjs — cs #209 (Aran 2026-12-16): apply ONE belt of the cs #197 South
// full-build drafts (ops/cs197/drafts/sv2/<LEGO>.json, one record per under-minimum LEGO) to cym_sv2_for_eng, as the
// reviewer marked them on the tap-to-mark review page.
//
// Item ids are the review page's (ops/cs197/review-page.cjs): <LEGO>M<n> = the record's moves[n-1];
// <LEGO>B<n> / <LEGO>U<n> = the n-th build / use draft.  Marks = the page's JSON export [{id, choice, text?}]:
//   accept | played      -> apply as drafted
//   own | option (text)  -> apply with the reviewer's text "Welsh / English" (B/U only; a recorded move cannot be reworded)
//   reject | null        -> skip
// B/U -> phrase.insert under the LEGO (next free B/U number, end of basket, decomposition from phrase-decomposer).
// M   -> re-basket of the recorded phrase: phrase.insert under the new LEGO with every clip copied, then phrase.delete
//        of the old id (precedent sv2-935 / sv2-753). It lands as USE (it fills a use slot, cs #179 reuse rule).
// Every write goes through POST /api/production/cym_sv2_for_eng/edit-batch: dry run always, apply only with
// APPLY_CONFIRM=1, ONE event; the door's undo file is copied to <out>/cym_sv2_for_eng.undo.json.
// Re-record pins (services/voice-engine/booth-pins-sv2-fullbuild.json, read by booth-wanted-phrases.cjs SV2_FULLBUILD_PINS):
//   each NEW phrase: Welsh for Dan (target1) and Eleri (target2) unless that slot's words already have a clip in the course;
//   English on Aran's card (human_aran_eng, known) only when no clip in cym_sv2_for_eng or cym_nv2_for_eng says that
//   English (one English text plays once across North and South). Moves keep their clips and get no pins.
// Usage (seeds files are Popty's GET /api/production/<course>/seeds, read-only):
//   node sv2-fullbuild-apply.cjs --belt White --drafts <dir|bundle.json> --marks marks.json --sv2 sv2.json --nv2 nv2.json --out ops/<dir> [--job 209]
//   APPLY_CONFIRM=1 node … (same args)                 # one edit event + undo copy + pins file section
//   node sv2-fullbuild-apply.cjs floor --belt White --sv2 sv2.json   # per-LEGO build/use counts vs 3 + 5 (+ checkBuildUsePhrases)
const fs = require('fs');
const path = require('path');
// --course cym_nv2_for_eng (cs #260, Aran 2026-12-16): same flow for North; --sv2 is then North's export and --nv2 South's
// (the other course, read only for 'does this English already have a clip'). Cast and pins file follow the course.
let COURSE = 'cym_sv2_for_eng';
const CASTS = {
  cym_sv2_for_eng: { voices: { target1: 'human_dan_cym_s', target2: 'human_eleri_cym_s', known: 'human_aran_eng' }, pins: 'booth-pins-sv2-fullbuild.json', label: 'South' },
  cym_nv2_for_eng: { voices: { target1: 'human_catrinlliar_cym_n', target2: 'human_aran_cym_n', known: 'human_aran_eng' }, pins: 'booth-pins-nv2-fullbuild.json', label: 'North' },
};
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const BELTS = [['White', 1, 7], ['Yellow', 8, 19], ['Orange', 20, 39], ['Green', 40, 79], ['Blue', 80, 149], ['Purple', 150, 279], ['Brown', 280, 399], ['Black', 400, 1e9]];
// cs #997: 'taught before' follows PLAY order — S0001-0137, then the S1000+ Hadau Creiddiol block, then S0138+.
const playOrder = (n) => (n <= 137 ? n : n >= 1000 ? 10000 + n : 100000 + n);
const band = (n) => BELTS.find(([, a, b]) => n >= a && n <= b)[0];
const COPY = ['introduce', 'status', 'register', 'difficulty', 'target_text_roman', 'known_gloss_segments', 'word_count', 'target_syllable_count',
  'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'target1_duration_ms', 'target2_duration_ms', 'lego_count'];

const sid = (id) => String(id).split(':').pop();
const norm = (s) => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?;:"«»]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s) => norm(s).split(' ').filter(Boolean);
/** The live gate's rule (word multiset). */
function contains(hay, needle) { const have = {}; for (const w of words(hay)) have[w] = (have[w] || 0) + 1; for (const w of words(needle)) { if (!have[w]) return false; have[w]--; } return true; }
function legoPosition(known, legoKnown) { const k = norm(known), l = norm(legoKnown); if (k === l || k.startsWith(l + ' ')) return 'start'; if (k.endsWith(' ' + l)) return 'end'; return 'middle'; }
function legosOf(api) { const out = []; for (const s of api.seeds) for (const l of s.legos || []) out.push({ ...l, seed_number: l.seed_number ?? s.seed_number }); return out; }

function loadDrafts(p, belt) {
  const st = fs.statSync(p);
  let recs = st.isDirectory() ? fs.readdirSync(p).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(p, f), 'utf8')))
    : (() => { const d = JSON.parse(fs.readFileSync(p, 'utf8')); return Array.isArray(d) ? d : Object.values(d); })();
  return recs.filter((r) => !belt || r.belt === belt).sort((a, b) => a.lego_id.localeCompare(b.lego_id));
}
/** The review page's items, same ids as ops/cs197/review-page.cjs. */
function itemsOf(recs) {
  const items = [];
  for (const r of recs) {
    (r.moves || []).forEach((m, i) => items.push({ id: `${r.lego_id}M${i + 1}`, kind: 'move', rec: r, move: m }));
    let nb = 0, nu = 0;
    for (const d of r.drafts || []) { const b = d.role === 'build'; items.push({ id: `${r.lego_id}${b ? 'B' : 'U'}${b ? ++nb : ++nu}`, kind: 'new', rec: r, draft: d }); }
  }
  return items;
}
/** "Welsh / English" -> {target, known}; null if it does not split in two. */
function parseOwn(text) { const parts = String(text || '').split(' / '); return parts.length === 2 && parts[0].trim() && parts[1].trim() ? { target: parts[0].trim(), known: parts[1].trim() } : null; }

/** Clip lookup by words: which normalised texts already have a linked clip, per slot role. */
function clipIndex(apis) {
  const ix = { known: new Set(), target1: new Set(), target2: new Set() };
  const add = (row) => { if (row.known_audio_id) ix.known.add(norm(row.known_text)); if (row.target1_audio_id) ix.target1.add(norm(row.target_text)); if (row.target2_audio_id) ix.target2.add(norm(row.target_text)); };
  for (const api of apis) for (const s of api.seeds) { add(s); for (const l of s.legos || []) { add(l); for (const p of l.basket_phrases || []) add(p); } }
  return ix;
}

function plan({ recs, marks, sv2, nv2, job = '209', ownAnyway = false }, dz = require('../../services/phrase-decomposer.cjs')) {
  const legos = legosOf(sv2), L = new Map(legos.map((l) => [l.lego_id, l]));
  const phrases = []; for (const l of legos) for (const p of l.basket_phrases || []) phrases.push({ ...p, _lego: l.lego_id });
  const P = new Map(phrases.map((p) => [p.id, p]));
  const clips = clipIndex([sv2, nv2].filter(Boolean));
  const M = new Map(marks.map((m) => [m.id, m]));
  const items = itemsOf(recs);
  const ops = [], problems = [], notes = [], pins = [], skipped = [], applied = [], duplicates = [], refused = [];
  const movedSrc = new Map(); // source phrase id -> item that moved it (cs #179/#197 bug: one Welsh phrase moved twice into S0014L01)
  const nextPos = new Map(), nextN = new Map(), basketKnown = new Map(), basketTarget = new Map(), deltas = new Map();
  const basket = (id) => phrases.filter((q) => q._lego === id);
  const seed = (id) => {
    if (nextPos.has(id)) return;
    const b = basket(id);
    nextPos.set(id, Math.max(0, ...b.map((q) => q.position || 0)) + 1);
    for (const R of ['B', 'U']) nextN.set(id + R, Math.max(0, ...b.filter((q) => new RegExp(`^${id}${R}\\d+$`).test(sid(q.id))).map((q) => Number(sid(q.id).slice(id.length + 1)))) + 1);
    basketKnown.set(id, new Set(b.map((q) => norm(q.known_text)))); basketTarget.set(id, new Set(b.map((q) => norm(q.target_text))));
  };
  const take = (id, R) => { const n = nextN.get(id + R); nextN.set(id + R, n + 1); const pos = nextPos.get(id); nextPos.set(id, pos + 1); return { newId: `${id}${R}${String(n).padStart(2, '0')}`, pos }; };
  const bump = (id, role, by) => { const d = deltas.get(id) || { build: 0, use: 0 }; d[role] += by; deltas.set(id, d); };
  for (const m of marks) if (!items.some((i) => i.id === m.id)) problems.push(`mark ${m.id} names no item of this belt`);
  for (const it of items) {
    const mk = M.get(it.id), choice = mk ? mk.choice : null;
    if (!choice || choice === 'reject') { skipped.push(`${it.id} ${choice || 'unanswered'}`); continue; }
    if (!['accept', 'played', 'own', 'option'].includes(choice)) { problems.push(`${it.id}: unknown choice ${choice}`); continue; }
    const to = L.get(it.rec.lego_id);
    if (!to || !to.is_new) { problems.push(`${it.id}: ${it.rec.lego_id} is not a new LEGO`); continue; }
    seed(to.lego_id);
    const vocab = legos.filter((l) => playOrder(l.seed_number) <= playOrder(to.seed_number)).map((l) => ({ lego_id: l.lego_id, target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number }));
    const anchor = { lego_id: to.lego_id, target_text: to.target_text, known_text: to.known_text };
    if (it.kind === 'move') {
      if (choice === 'own' || choice === 'option') { problems.push(`${it.id}: own wording on a recorded move (its clips say the old words) — apply as a separate edit`); continue; }
      const p = P.get(it.move.id);
      if (!p) { problems.push(`${it.id}: ${it.move.id} no longer exists`); continue; }
      if (p._lego !== it.move.from || norm(p.target_text) !== norm(it.move.target) || norm(p.known_text) !== norm(it.move.known)) { problems.push(`${it.id}: ${sid(p.id)} changed since the draft (now under ${p._lego}: ${p.known_text} | ${p.target_text})`); continue; }
      // The live gate is the Welsh side (checkWordContainment); English not containing the LEGO's English is reported, not refused (the reviewer saw it).
      if (!contains(p.target_text, to.target_text)) { refused.push(`${it.id}: ${sid(p.id)} "${p.target_text}" does not contain ${to.lego_id} (${to.target_text}) — not moved`); continue; } // reported, the rest of the belt applies (cs #260 S0108L01M1)
      if (!contains(p.known_text, to.known_text)) notes.push(`${it.id} WARN English "${p.known_text}" does not contain "${to.known_text}" (Welsh does; reviewer accepted)`);
      // Apply a move once: the same source row, or a second row with the same Welsh, is reported and skipped, never inserted twice.
      if (movedSrc.has(p.id)) { duplicates.push(`${it.id}: ${sid(p.id)} already moved by ${movedSrc.get(p.id)}`); continue; }
      if (basketTarget.get(to.lego_id).has(norm(p.target_text))) { duplicates.push(`${it.id}: Welsh "${p.target_text}" (${sid(p.id)}) already in ${to.lego_id}'s basket — not moved`); continue; }
      if (basketKnown.get(to.lego_id).has(norm(p.known_text))) { problems.push(`${it.id}: English already in ${to.lego_id}'s basket`); continue; }
      const { newId, pos } = take(to.lego_id, 'U');
      const dec = dz.decomposeAnchored(p.target_text, vocab, anchor, COURSE);
      const row = { id: `${COURSE}:${newId}`, course_code: COURSE, seed_number: to.seed_number, lego_index: to.lego_index, known_text: p.known_text, target_text: p.target_text,
        position: pos, lego_position: legoPosition(p.known_text, to.known_text), phrase_role: 'use', connected_lego_ids: [],
        metadata: { ...(p.metadata || {}), moved_from: sid(p.id), source: `${COURSE === "cym_nv2_for_eng" ? "cs #237" : "cs #197"} move, reviewed (cs #${job})`, job } };
      for (const c of COPY) if (p[c] !== undefined && p[c] !== null) row[c] = p[c];
      if (dec && dec.kind !== 'error' && dec.blocks) { row.decomposition = dec.blocks; row.connected_lego_ids = [...new Set(dec.blocks.map((b) => b.legoId).filter((x) => x && x !== to.lego_id))]; }
      else { refused.push(`${it.id}: ${sid(p.id)} "${p.target_text}" does not tile under ${to.lego_id} (the LEGO is not in it as a unit; ${dec && dec.kind}) — not moved`); continue; } // a move draft whose phrase lacks the LEGO is refused, the rest of the belt still applies (#209 Orange S0036L01M2)
      ops.push({ op: 'phrase.insert', row });
      ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text } });
      movedSrc.set(p.id, it.id); basketTarget.get(to.lego_id).add(norm(p.target_text));
      basketKnown.get(to.lego_id).add(norm(p.known_text)); bump(to.lego_id, 'use', 1); bump(p._lego, p.phrase_role, -1);
      applied.push({ item: it.id, kind: 'move', from: sid(p.id), id: newId, role: 'use', known: p.known_text, target: p.target_text });
      notes.push(`${it.id} MOVE ${sid(p.id)} (${p.phrase_role}) -> ${newId} use: ${p.known_text} | ${p.target_text}`);
      continue;
    }
    const own = choice === 'own' || choice === 'option' ? parseOwn(mk.text) : null;
    if ((choice === 'own' || choice === 'option') && !own) { problems.push(`${it.id}: own wording "${mk.text}" is not "Welsh / English"`); continue; }
    const target = own ? own.target : it.draft.target, known = own ? own.known : it.draft.known, role = it.draft.role;
    // cs #295 (Aran 16 Dec): his own Welsh is applied exactly as written even when it no longer holds the LEGO's words
    // (e.g. "dw i’n caru chdi" under 'yn caru'); with ownAnyway that is reported, not refused.
    if (!contains(target, to.target_text)) { if (own && ownAnyway) notes.push(`${it.id} OWN-LACKS-LEGO "${target}" does not contain ${to.lego_id} (${to.target_text}) — applied as Aran wrote it`); else { problems.push(`${it.id}: "${target}" does not contain ${to.lego_id} (${to.target_text})`); continue; } }
    if (!contains(known, to.known_text)) notes.push(`${it.id} WARN English "${known}" does not contain "${to.known_text}" (Welsh does; reviewer accepted)`);
    if (basketKnown.get(to.lego_id).has(norm(known)) || basketTarget.get(to.lego_id).has(norm(target))) { problems.push(`${it.id}: already in ${to.lego_id}'s basket`); continue; }
    const dec = dz.decomposeAnchored(target, vocab, anchor, COURSE);
    if (!(dec && dec.kind !== 'error' && dec.blocks) && !(own && ownAnyway && dec && dec.blocks)) { problems.push(`${it.id}: decomposer could not tile "${target}" from LEGOs taught by seed ${to.seed_number} (${dec && dec.kind})`); continue; }
    const { newId, pos } = take(to.lego_id, role === 'build' ? 'B' : 'U');
    const row = { id: `${COURSE}:${newId}`, course_code: COURSE, seed_number: to.seed_number, lego_index: to.lego_index, known_text: known, target_text: target,
      position: pos, lego_position: legoPosition(known, to.known_text), phrase_role: role, status: 'released', introduce: true, version: 1,
      word_count: target.split(/\s+/).length, lego_count: 1, decomposition: dec.blocks,
      connected_lego_ids: [...new Set(dec.blocks.map((b) => b.legoId).filter((x) => x && x !== to.lego_id))],
      metadata: { source: `${COURSE === "cym_nv2_for_eng" ? "cs #237" : "cs #197"} draft${own ? ' (reviewer wording)' : ''}, reviewed (cs #${job})`, review_item: it.id, job } };
    ops.push({ op: 'phrase.insert', row });
    basketKnown.get(to.lego_id).add(norm(known)); basketTarget.get(to.lego_id).add(norm(target)); bump(to.lego_id, role, 1);
    const pinned = [];
    for (const slot of ['target1', 'target2', 'known']) {
      const text = slot === 'known' ? known : target;
      if (clips[slot].has(norm(text))) continue;
      pins.push([newId, slot, CASTS[COURSE].voices[slot], text]); pinned.push(slot);
      if (slot === 'known') clips.known.add(norm(text)); // one English pin per text, even within this batch
    }
    applied.push({ item: it.id, kind: own ? 'own' : 'new', id: newId, role, known, target, pinned });
    notes.push(`${it.id} NEW ${newId} ${role}${own ? ' (own wording)' : ''}: ${known} | ${target}  pins: ${pinned.join(',') || 'none (clips exist)'}  [${dec.blocks.map((b) => b.legoId || '·').join(' ')}]`);
  }
  for (const [id, d] of deltas) {
    const b = basket(id), cnt = (r) => b.filter((q) => q.phrase_role === r).length;
    notes.push(`${id}: build ${cnt('build')} -> ${cnt('build') + d.build}, use ${cnt('use')} -> ${cnt('use') + d.use}`);
  }
  return { ops, problems, notes, pins, skipped, applied, duplicates, refused, items: items.length };
}

/** Per-LEGO counts for a belt's NEW LEGOs, strict 3 build + 5 use, plus the course builder's checkBuildUsePhrases verdict. */
function floor(sv2, belt) {
  const { checkBuildUsePhrases } = require('../../services/course-builder/lib/phrase-structure.cjs');
  const out = [];
  for (const l of legosOf(sv2).filter((x) => x.is_new && band(x.seed_number) === belt)) {
    const ps = (l.basket_phrases || []).filter((p) => p.phrase_role !== 'component');
    const b = ps.filter((p) => p.phrase_role === 'build'), u = ps.filter((p) => p.phrase_role === 'use');
    const log = console.log; console.log = () => {};
    let v; try { v = checkBuildUsePhrases({ idx: l.lego_index, target: l.target_text, build: b.map((p) => ({ target: p.target_text, known: p.known_text })), use: u.map((p) => ({ target: p.target_text, known: p.known_text })) }, COURSE, l.seed_number); } finally { console.log = log; }
    out.push({ lego: l.lego_id, target: l.target_text, build: b.length, use: u.length, meets_3_5: b.length >= 3 && u.length >= 5, gate: v.valid ? 'ok' : v.error, counted: v.details ? `${v.details.build}+${v.details.use}` : '' });
  }
  return out;
}

function args(argv) { const o = { _: [] }; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[++i]; else o._.push(argv[i]); return o; }

async function main() {
  const a = args(process.argv.slice(2));
  if (a.course) { if (!CASTS[a.course]) throw new Error(`no cast for ${a.course}`); COURSE = a.course; }
  const PINS_FILE = path.join(__dirname, '../../services/voice-engine', CASTS[COURSE].pins);
  const rd = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  if (a._[0] === 'floor') { for (const r of floor(rd(a.sv2), a.belt)) console.log(`${r.lego} ${r.meets_3_5 ? 'MEETS' : 'SHORT'} ${r.build}b+${r.use}u  gate:${r.gate}  "${r.target}"`); return; }
  for (const k of ['belt', 'drafts', 'marks', 'sv2', 'nv2', 'out']) if (!a[k]) throw new Error(`missing --${k}`);
  const job = a.job || '209';
  const p = plan({ recs: loadDrafts(a.drafts, a.belt), marks: rd(a.marks), sv2: rd(a.sv2), nv2: rd(a.nv2), job, ownAnyway: a['own-anyway'] === '1' });
  console.log(`${a.belt}: ${p.items} items, ${p.applied.length} to apply, ${p.skipped.length} skipped, ${p.pins.length} pins, ${p.ops.length} ops`);
  for (const n of p.notes) console.log('  ', n);
  for (const s of p.skipped) console.log('   skip', s);
  for (const d of p.duplicates) console.log('   DUPLICATE (not applied)', d);
  for (const d of p.refused) console.log('   REFUSED (not applied)', d);
  if (p.problems.length) { console.log('STOP:', p.problems); process.exitCode = 1; return; }
  fs.mkdirSync(a.out, { recursive: true });
  fs.writeFileSync(path.join(a.out, 'plan.json'), JSON.stringify({ belt: a.belt, applied: p.applied, skipped: p.skipped, duplicates: p.duplicates, refused: p.refused, pins: p.pins, ops: p.ops }, null, 1));
  const AGENT = `sv2-fullbuild-apply ${COURSE} ${a.belt} (cs #${job})`;
  const post = async (body) => {
    for (let i = 0; ; i++) {
      const r = await fetch(`${POPTY}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body) });
      if (r.status === 503 && i < 20) { console.log('503 (Popty draining), retry in 30 s'); await new Promise((s) => setTimeout(s, 30000)); continue; }
      return { status: r.status, body: await r.json().catch(() => ({})) };
    }
  };
  // The door takes at most 100 ops a request (cs #260 Blue: 217): split into chunks, never parting a move's insert from its delete.
  const chunks = []; let cur = [];
  for (let k = 0; k < p.ops.length; k++) {
    const pair = p.ops[k].op === 'phrase.insert' && p.ops[k + 1] && p.ops[k + 1].op === 'phrase.delete' ? [p.ops[k], p.ops[++k]] : [p.ops[k]];
    if (cur.length + pair.length > 100) { chunks.push(cur); cur = []; }
    cur.push(...pair);
  }
  if (cur.length) chunks.push(cur);
  for (const [n, c] of chunks.entries()) {
    const dry = await post({ ops: c });
    console.log(`dry run ${n + 1}/${chunks.length} ${dry.status} ${dry.body.error || ''} (${c.length} ops)`);
    if (dry.status !== 200) { console.log(JSON.stringify(dry.body).slice(0, 3000)); process.exitCode = 1; return; }
  }
  if (process.env.APPLY_CONFIRM !== '1') return;
  const events = [], results = [];
  for (const [n, c] of chunks.entries()) {
    const ap = await post({ ops: c, apply: true }); results.push({ ops: c, result: ap });
    fs.writeFileSync(path.join(a.out, 'apply.result.json'), JSON.stringify(chunks.length > 1 ? results : results[0], null, 1));
    console.log(`APPLIED ${n + 1}/${chunks.length} ${ap.status} event ${ap.body.event_id} undo ${ap.body.undo_file} ${ap.body.error || ''}`);
    if (ap.status !== 200 || !ap.body.event_id) { process.exitCode = 1; return; }
    events.push(ap.body.event_id);
    const cand = [ap.body.undo_file, path.join(process.env.HOME, 'ssi-evidence/ssi-dashboard-v7/ops/course-edit-undo', COURSE, path.basename(ap.body.undo_file || ''))];
    const found = cand.find((x) => x && fs.existsSync(x)), dest = path.join(a.out, `${COURSE}.undo${chunks.length > 1 ? '.' + (n + 1) : ''}.json`);
    if (found) fs.copyFileSync(found, dest); else console.log('UNDO FILE NOT FOUND LOCALLY — copy it to', dest, 'from', ap.body.undo_file);
  }
  const ap = { body: { event_id: events.join(',') } };
  // Pins: this belt's section of the shared pins file (replaced whole, so a re-run never doubles).
  const all = fs.existsSync(PINS_FILE) ? rd(PINS_FILE) : { belts: {} };
  all.belts[a.belt] = { job, event_id: ap.body.event_id, pinnedAt: new Date().toISOString().slice(0, 10), reason: a.reason || `South ${a.belt} new practice (Deborah, reviewed)`, pins: p.pins };
  fs.writeFileSync(PINS_FILE, JSON.stringify(all, null, 1) + '\n');
  console.log(`pins: ${p.pins.length} written to ${path.relative(process.cwd(), PINS_FILE)} (belt ${a.belt})`);
}
if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { plan, floor, itemsOf, loadDrafts, parseOwn, contains };
