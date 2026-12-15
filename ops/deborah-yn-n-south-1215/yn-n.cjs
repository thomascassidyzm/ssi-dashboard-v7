#!/usr/bin/env node
// Deborah’s spelling ruling 15 Dec 13:24Z, Welsh v2 SOUTH: one separate 'yn' after a vowel-ending word → ’n, on the
// 121 rows she accepted on review page ca16f86f. Copy of ops/deborah-6001-wyt-ti-meddwl-comma-1208 (relabel-then-row,
// every clip kept, same ids; welsh-question-marks-apply.cjs buildOps). TEXT-ONLY: no render, no unlink.
//
//   node yn-n.cjs --course <code>            dry run: writes <code>.dryrun.json + <code>.plan.json
//   node yn-n.cjs --course <code> --apply    applies, writes <code>.applied.json (undo_file named inside)
//   node yn-n.cjs --course <code> --verify   re-reads live: text and the same clip ids per slot
//   add --only <S-code> to any of these to run one row alone
const fs = require('fs');
const path = require('path');
const { buildOps, clipRefs, probeClips, linksKept } = require('../../tools/course-optimization/welsh-question-marks-apply.cjs');

const BASE = process.env.POPTY_URL || 'http://localhost:3470';
const AGENT = 'deborah-watson-yn-n-south-1215';
const OUT = path.dirname(__filename);
const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null);
const C = arg('--course');
const apply = process.argv.includes('--apply');
const verify = process.argv.includes('--verify');
// --only <S-code>: one row alone (a row added after its course was applied); files get the S-code in their name.
const ONLY = arg('--only');
const PFX = ONLY ? `${C}.${ONLY}` : C;

// Rows: Deborah's review page ca16f86f (saved as review-state.json), only items she answered "accept" (121 of 125;
// the 4 "own" answers go to Aran). Each item: source "#N  <Welsh>  /  <English>", proposed = the Welsh with ONE
// separate 'yn' after a vowel-ending word joined into ’n. STOP RULE: live Welsh must equal the page's source Welsh
// exactly, the proposed text must be that Welsh with exactly one 'X yn' → 'X’n', and the live English must equal
// the page's English (it stays unchanged). Anything else is SKIPPED and listed.
const RS = JSON.parse(fs.readFileSync(path.join(OUT, 'review-state.json'), 'utf8'));
const EXCLUDE = new Set(['S1142L02U01', 'S1362L01B03', 'S1474L01B02', 'S1474L01U02']);
const ROWS = { cym_sv2_for_eng: RS.items.filter((i) => RS.answers[i.id] && RS.answers[i.id].choice === 'accept' && !EXCLUDE.has(i.id)).map((i) => {
  const m = /^#(\d+)\s+(.*?)\s+\/\s+(.*)$/su.exec(i.source);
  return [i.id, +m[1], m[2], m[3], i.proposed];
}) };
// cs #783: Aran's 15 Dec 13:36Z 'ma hen fenyw' -> 'mae hen fenyw' changed the live text of U03/U05; with --ma-mae the page's
// source and proposed text are read with that one change so the stop rule compares against the current live Welsh.
if (process.argv.includes('--ma-mae')) for (const r of ROWS.cym_sv2_for_eng) if (/^ma hen fenyw /.test(r[2])) { r[2] = 'mae' + r[2].slice(2); r[4] = 'mae' + r[4].slice(2); }
if (ROWS.cym_sv2_for_eng.length !== 121) throw new Error(`expected 121 accepted rows, got ${ROWS.cym_sv2_for_eng.length}`);
// The one allowed edit: exactly one ' yn' after a vowel-ending word removed and joined as ’n.
function joinsOneYn(from, to) {
  const rx = /(?<=[aeiouwyâêîôûŵŷáéíóúàèìòùäëïöü]) yn(?!\p{L})/giu;
  let n = 0;
  for (const m of from.matchAll(rx)) if (from.slice(0, m.index) + '’n' + from.slice(m.index + 3) === to) n++;
  return n === 1;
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
// Tile links: one entry per decomposition tile, the LEGO it points at (null = ghost/punctuation tile).
const tiles = (p) => (p.decomposition || []).map((d) => ({ lego: d.legoId || null, target: d.target, known: d.known }));
const audio = (r) => ({ known: r.known_audio_id || null, target1: r.target1_audio_id || null, target2: r.target2_audio_id || null });

(async () => {
  if (!ROWS[C]) throw new Error('--course cym_sv2_for_eng');
  if (ONLY && !ROWS[C].some((r) => r[0] === ONLY)) throw new Error(`--only ${ONLY}: not on the ${C} list`);
  console.error(new Date().toISOString(), 'read'); const data = await getJson(`${BASE}/api/production/${C}/seeds?status=all`); console.error(new Date().toISOString(), 'read done');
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
      const ta = tiles(p); rows.push({ id: r.id, n: r.n, target: p.target_text, known: p.known_text, clips: audio(p), tilesBefore: r.tilesBefore, tilesAfter: ta,
        tileLegosMoved: JSON.stringify((r.tilesBefore || []).map((x) => x.lego)) !== JSON.stringify(ta.map((x) => x.lego)) });
    }
    const v = { course: C, at: new Date().toISOString(), rows, bad };
    fs.writeFileSync(`${OUT}/${PFX}.verify.json`, JSON.stringify(v, null, 1));
    console.log(JSON.stringify({ rows: rows.length, bad }, null, 1));
    process.exit(bad.length ? 2 : 0);
  }

  const chg = [], skipped = [];
  for (const [sfx, n, src, eng, prop] of ROWS[C].filter((r) => !ONLY || r[0] === ONLY)) {
    const id = `${C}:${sfx}`, p = live.get(id);
    if (!p) { skipped.push({ id, n, why: 'not found live' }); continue; }
    const why = p.target_text !== src ? `live Welsh '${p.target_text}' is not the page's '${src}'`
      : !/(?<!\p{L})yn(?!\p{L})/iu.test(p.target_text) ? `live Welsh has no separate 'yn'`
      : !joinsOneYn(src, prop) ? `proposed '${prop}' is not one 'yn' joined as ’n`
      : p.known_text !== eng ? `live English '${p.known_text}' is not the page's '${eng}'`
      : null;
    if (why) { skipped.push({ id, n, target: p.target_text, known: p.known_text, why }); continue; }
    chg.push({ kind: 'phrase', id, n, known: p.known_text, target: p.target_text, newKnown: null, newTarget: prop, audio: audio(p), presentation: p.presentation_audio_id || null, tilesBefore: tiles(p) });
  }
  const ids = new Set();
  for (const c of chg) for (const k of ['known', 'target1', 'target2']) if (c.audio[k]) ids.add(c.audio[k]);
  // The door takes ≤100 ops a request: probe in chunks.
  const found = new Map(), unknown = [], all = [...ids];
  for (let i = 0; i < all.length; i += 25) {
    console.error(new Date().toISOString(), "probe", i); const r = await probeClips(all.slice(i, i + 25), [C, C === 'cym_nv2_for_eng' ? 'cym_sv2_for_eng' : 'cym_nv2_for_eng']);
    for (const [k, v] of r.found) found.set(k, v); unknown.push(...r.unknown);
  }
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
  if (apply && plan.holds.length) throw new Error(`refusing to apply with ${plan.holds.length} holds`);
  // The door takes ≤100 ops a request. Rows sharing a relabelled clip stay in one batch (union by clip id);
  // each batch = its clips' relabels first, then its row updates, then its links: one short transaction and event each.
  const parent = new Map(rows.map((c) => [c.id, c.id]));
  const find = (x) => (parent.get(x) === x ? x : find(parent.get(x)));
  const byClip = new Map();
  for (const c of rows) for (const k of ['known', 'target1', 'target2']) { const a = c.audio[k]; if (!a) continue;
    if (byClip.has(a)) parent.set(find(c.id), find(byClip.get(a))); else byClip.set(a, c.id); }
  const groupOf = (op) => op.phrase_id ? find(op.phrase_id) : find(byClip.get(op.audio_id));
  const groups = new Map();
  for (const op of plan.ops) { const g = groupOf(op); if (!g) throw new Error(`op not tied to a row: ${JSON.stringify(op)}`);
    if (!groups.has(g)) groups.set(g, []); groups.get(g).push(op); }
  const batches = [[]];
  for (const ops of groups.values()) {
    if (ops.length > 100) throw new Error(`one clip group needs ${ops.length} ops`);
    if (batches.at(-1).length + ops.length > 100) batches.push([]);
    batches.at(-1).push(...ops);
  }
  const rank = (o) => (o.op === 'audio.update' ? 0 : o.op === 'audio.link' ? 2 : 1);
  for (const b of batches) b.sort((x, y) => rank(x) - rank(y));
  const out = [];
  for (const [i, ops] of batches.entries()) {
    const r = await post({ ops, apply });
    const lost = r.results ? linksKept(r.results) : null;
    if (apply && lost && lost.length) console.error('LINKS LOST on apply', lost);
    out.push({ batch: i + 1, ops: ops.length, ok: r.ok, error: r.error, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, linksLost: lost, response: r });
    console.log(JSON.stringify({ batch: i + 1, ok: r.ok, error: r.error, code: r.code, applied: r.applied, event_id: r.event_id, undo_file: r.undo_file, ops: ops.length, linksLost: lost }));
    if (!r.ok) break;
  }
  fs.writeFileSync(`${OUT}/${PFX}.${apply ? 'applied' : 'dryrun'}.json`, JSON.stringify({ skipped, holds: plan.holds, batches: out }, null, 1));
  console.log(JSON.stringify({ ops: plan.ops.length, batches: batches.length, rows: rows.length, relabels: plan.relabelCount, relinks: plan.relinkCount, holds: plan.holds, skipped, unknownClips: unknown }, null, 1));
  for (const c of rows) console.log(' ', c.id.split(':')[1], `#${c.n}`, JSON.stringify(c.newTarget), '|', JSON.stringify(c.newKnown || c.known));
})().catch((e) => { console.error(e.stack, e.cause); process.exit(1); });
