#!/usr/bin/env node
'use strict';
// tools/course-optimization/ita-che-cosa-920-2026-12-02.cjs — cs #920: ita_for_eng, one form for interrogative "what".
// Kai, 2 Dec 2026 12:34Z: "Make *che cosa* the one form for "what"? Y". Every bare interrogative "cosa" becomes "che cosa"
// (seed 12 "cosa succederà" → "che cosa succederà"; LEGO S0380L02 "cosa voleva" → "che cosa voleva", which now tiles seed 380).
//
// HELD, never changed here (listed in the output):
//   Q9   "cosa" straight after a preposition (di/a/per/con/su/da/in + articulated) — pending Kai (audit Q9)
//   whatever  "qualunque cosa" — not an interrogative
//   noun "cosa" = thing: after an article/determiner/adjective, or any row whose English has no "what"
//
// Per row: seed.update / lego.update / phrase.update with expect = the live text planned from (drift aborts → re-plan),
// and audio.link of target1+target2 to a clip that speaks the NEW words, in the same transaction (the text-change trigger
// clears the old clips). Clips come from POST /api/audio/render (library first, one render on a miss) BEFORE the batch.
// Gender: each new text gets the old text's gender-expansion row carried over (cosa → che cosa inside it), or a null row.
//
//   node … <fresh seeds.json> <outdir>                   # plan + render quote + batch dry run
//   RENDER=1 node …                                     # also gender rows + clips (library first)
//   RENDER=1 APPLY_CONFIRM=1 [ONLY=id,id] node …        # and applies (ONLY = pilot subset)
const fs = require('fs');
const path = require('path');
const COURSE = 'ita_for_eng';
const AGENT = 'kai-920-ita-che-cosa';
const PURPOSE = 'ita_for_eng che cosa standardisation, Kai YES 2 Dec';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const CAP = Number(process.env.CHAR_CAP || 6300);
const sid = (id) => String(id).split(':').pop();
const PREP = new Set(['di', 'a', 'per', 'con', 'su', 'da', 'in', 'tra', 'fra', 'del', 'della', 'dei', 'al', 'alla', 'nel', 'nella', 'sul', 'sulla', 'dal', 'dalla']);
const NOUN_BEFORE = new Set(['la', "l'", 'una', "un'", 'ogni', 'questa', 'quella', 'altra', 'stessa', 'nessuna', 'qualche', 'sola', 'prima', 'ultima', 'buona', 'brutta', 'vera', "l'unica", 'unica', 'mia', 'tua', 'sua', 'tale', 'bella', 'grande', 'piccola', 'strana']);
const norm = (s) => String(s || '').toLowerCase().replace(/’/g, "'").replace(/[.,!?;:"«»]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Pure: classify every bare "cosa" in a target text; return {next, holds} — next is null when nothing changes. */
function rewrite(target, known) {
  const holds = []; let changed = false;
  const next = String(target).replace(/(?<![\p{L}'])cosa(?!\p{L})/giu, (m, off, all) => {
    const before = all.slice(0, off).trimEnd();
    const prev = ((before.match(/[\p{L}']+$/u) || [''])[0]).toLowerCase();
    if (prev === 'che') return m;
    if (prev === 'qualunque' || prev === 'qualsiasi') { holds.push('whatever (qualunque cosa)'); return m; }
    if (PREP.has(prev)) { holds.push(`Q9 (${prev} cosa)`); return m; }
    if (NOUN_BEFORE.has(prev) || !/\bwhat\b/i.test(known || '')) { holds.push(`noun (${prev || '—'} cosa = thing)`); return m; }
    changed = true; return m === 'Cosa' ? 'Che cosa' : 'che cosa';
  });
  return { next: changed ? next : null, holds };
}

function rows(api) {
  const out = [];
  for (const s of api.seeds) {
    out.push({ kind: 'seed', id: `seed ${s.seed_number}`, key: s.seed_number, seed: s.seed_number, row: s });
    for (const l of s.legos || []) {
      out.push({ kind: 'lego', id: l.lego_id, key: l.lego_id, seed: s.seed_number, row: l });
      for (const p of l.basket_phrases || []) out.push({ kind: 'phrase', id: sid(p.id), key: p.id, seed: s.seed_number, lego: l.lego_id, row: p });
    }
  }
  return out;
}

/** Pure: the changes and holds for the whole course; a row "whatever"-held keeps all its words (never a half edit). */
function plan(api) {
  const changes = [], held = [];
  for (const r of rows(api)) {
    const t = r.row.target_text || '';
    if (!/(?<![\p{L}'])cosa(?!\p{L})/iu.test(t)) continue;
    const { next, holds } = rewrite(t, r.row.known_text);
    if (holds.some((h) => h.startsWith('whatever'))) { held.push({ ...pick(r), why: holds.join('; ') }); continue; }
    if (next) changes.push({ ...pick(r), to: next, partHolds: holds });
    else if (holds.length) held.push({ ...pick(r), why: holds.join('; ') });
  }
  return { changes, held };
}
const pick = (r) => ({ kind: r.kind, id: r.id, key: r.key, seed: r.seed, lego: r.lego, known: r.row.known_text, from: r.row.target_text,
  clips: { target1: r.row.target1_audio_id, target2: r.row.target2_audio_id }, components: r.row.components, rowId: r.row.id });

/** Pure: does the change make any English prompt answer two different Italian texts (ZUT) that it did not before? */
function zut(api, changes) {
  const to = new Map(changes.map((c) => [`${c.kind}:${c.key}`, c.to]));
  const before = new Map(), after = new Map();
  for (const r of rows(api)) {
    if (r.kind === 'lego' && r.row.type === 'M') continue;
    const k = norm(r.row.known_text); if (!k) continue;
    const tb = norm(r.row.target_text), ta = norm(to.get(`${r.kind}:${r.key}`) || r.row.target_text);
    (before.get(k) || before.set(k, new Set()).get(k)).add(tb);
    (after.get(k) || after.set(k, new Set()).get(k)).add(ta);
  }
  const fresh = [];
  for (const [k, s] of after) if (s.size > 1 && s.size >= (before.get(k) || new Set()).size && [...s].some((t) => !before.get(k).has(t))) fresh.push({ known: k, targets: [...s], before: [...before.get(k)] });
  return fresh;
}

async function post(url, body) {
  // a dropped connection is reported, never retried here: a render may have happened server-side, and a re-run asks the
  // library first, so the next run links it for free
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body), signal: AbortSignal.timeout(600000) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  } catch (e) { return { status: 0, body: { error: `fetch: ${e.message}`, code: 'FETCH_FAILED' } }; }
}
async function get(url) { return fetch(url, { headers: { 'x-agent-id': AGENT } }).then((x) => x.json()); }

function ops(api, changes, clips, dz = require('../../services/phrase-decomposer.cjs')) {
  const legos = []; for (const s of api.seeds) for (const l of s.legos || []) legos.push(l);
  const newLego = new Map(changes.filter((c) => c.kind === 'lego').map((c) => [c.key, c.to]));
  const vocabAt = (n) => legos.filter((l) => l.seed_number <= n).map((l) => ({ lego_id: l.lego_id, target_text: newLego.get(l.lego_id) || l.target_text, known_text: l.known_text, seed_number: l.seed_number }));
  const out = [], held = [];
  const order = { lego: 0, seed: 1, phrase: 2 };
  for (const c of [...changes].sort((a, b) => order[a.kind] - order[b.kind])) {
    const cl = clips[c.id] || {};
    if (!cl.target1 || !cl.target2) { held.push({ ...c, why: `no clip for ${['target1', 'target2'].filter((s) => !cl[s]).join(', ')}` }); continue; }
    const expect = { target_text: c.from, known_text: c.known };
    if (c.kind === 'seed') out.push({ op: 'seed.update', seed_number: c.key, set: { target_text: c.to }, expect });
    else if (c.kind === 'lego') {
      const set = { target_text: c.to };
      if (Array.isArray(c.components)) set.components = c.components.map((x) => ({ ...x, target: rewrite(x.target, x.known).next || x.target }));
      out.push({ op: 'lego.update', lego_id: c.key, set, expect });
    } else {
      const set = { target_text: c.to };
      const lego = legos.find((l) => l.lego_id === c.lego);
      const dec = lego && dz.decomposeAnchored(c.to, vocabAt(lego.seed_number), { lego_id: lego.lego_id, target_text: newLego.get(lego.lego_id) || lego.target_text, known_text: lego.known_text }, COURSE);
      if (dec && dec.kind !== 'error' && dec.blocks) set.decomposition = dec.blocks;
      out.push({ op: 'phrase.update', phrase_id: c.key, set, expect });
    }
    const target = c.kind === 'seed' ? { target: 'seed', seed_number: c.key } : c.kind === 'lego' ? { target: 'lego', lego_id: c.key } : { target: 'phrase', phrase_id: c.key };
    for (const slot of ['target1', 'target2']) out.push({ op: 'audio.link', ...target, slot, audio_id: cl[slot] });
  }
  return { ops: out, held };
}

async function main() {
  const [seedsFile, outDir] = process.argv.slice(2);
  if (!outDir) throw new Error('usage: <fresh seeds.json> <outdir>');
  fs.mkdirSync(outDir, { recursive: true });
  const api = JSON.parse(fs.readFileSync(seedsFile, 'utf8'));
  const p = plan(api);
  const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
  // SKIP: rows held as "mismatch" — another job changed them after this job planned them; never overwritten
  const skip = new Set((process.env.SKIP || '').split(',').filter(Boolean));
  const changes = (only ? p.changes.filter((c) => only.has(c.id)) : p.changes).filter((c) => !skip.has(c.id));
  fs.writeFileSync(path.join(outDir, 'plan.json'), JSON.stringify(p, null, 1));
  console.log(`plan: ${p.changes.length} change, ${p.held.length} held${only ? `; this run ${changes.length}` : ''}`);
  const z = zut(api, p.changes); console.log(`new ZUT clashes: ${z.length}`); for (const x of z) console.log('  ZUT', JSON.stringify(x));
  if (z.length) return;
  const RENDER = process.env.RENDER === '1';
  // gender rows for each new text: carry the old text's expansions over (cosa → che cosa), else a null row (spoken as written)
  const gops = [];
  for (const c of changes) {
    const have = ((await get(`${POPTY}/api/production/${COURSE}/gender-expansions?text=${encodeURIComponent(c.to)}`)).rows || [])[0];
    if (have) continue;
    const old = ((await get(`${POPTY}/api/production/${COURSE}/gender-expansions?text=${encodeURIComponent(c.from)}`)).rows || [])[0];
    const sw = (s) => (s ? rewrite(s, c.known).next || s : null);
    if (!gops.some((g) => g.row.original_text === c.to)) gops.push({ op: 'gender.insert', row: { course_code: COURSE, original_text: c.to, language: 'ita', expanded_f: sw(old && old.expanded_f), expanded_m: sw(old && old.expanded_m), text_side: 'target', processed_at: new Date().toISOString() } });
  }
  if (gops.length) {
    const gd = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: gops });
    console.log(`gender rows: ${gops.length} ops (${gops.filter((g) => g.row.expanded_f || g.row.expanded_m).length} carried), dry run ${gd.status} ${gd.body.error || ''}`);
    if (gd.status !== 200) return;
    if (RENDER) {
      const ga = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: gops, apply: true });
      fs.writeFileSync(path.join(outDir, `gender-applied-${ga.body.event_id || 'failed'}.json`), JSON.stringify({ ops: gops, response: ga.body }, null, 1));
      console.log(`gender rows APPLIED ${ga.status} event ${ga.body.event_id}`);
      if (ga.status !== 200) return;
    }
  }
  const clipsFile = path.join(outDir, 'clips.json');
  const clips = fs.existsSync(clipsFile) ? JSON.parse(fs.readFileSync(clipsFile, 'utf8')) : {};
  let spend = 0; const refused = [];
  for (const c of changes) for (const slot of ['target1', 'target2']) {
    if (clips[c.id] && clips[c.id][slot]) continue;
    const res = await post(`${POPTY}/api/audio/render`, { courseCode: COURSE, role: slot, text: c.to, purpose: `${PURPOSE} (cs #920 ${c.id})`, dryRun: !RENDER });
    if (res.status !== 200 || !res.body.ok) { refused.push({ id: c.id, slot, status: res.status, code: res.body.code, error: res.body.error }); continue; }
    const n = res.body.wouldSpendChars || res.body.charsSpent || 0;
    if (!RENDER && spend + n > CAP) { refused.push({ id: c.id, slot, code: 'OVER_JOB_CAP', would: n }); continue; }
    spend += n;
    if (res.body.audioId && res.body.renderText && norm(res.body.renderText) !== norm(c.to)) { refused.push({ id: c.id, slot, code: 'SPOKEN_DIFFERS', spoken: res.body.renderText, audioId: res.body.audioId }); continue; }
    if (res.body.audioId) { clips[c.id] = clips[c.id] || {}; Object.assign(clips[c.id], { [slot]: res.body.audioId, [`${slot}_source`]: res.body.source, [`${slot}_chars`]: res.body.charsSpent || 0 }); }
    if (RENDER) fs.writeFileSync(clipsFile, JSON.stringify(clips, null, 1));
    console.log(`  ${c.id} ${slot} ${res.body.source} ${n} "${c.to}"`);
  }
  console.log(`${changes.length * 2} slots, ${RENDER ? 'spent' : 'would spend'} ${spend} chars (cap ${CAP}), ${refused.length} refused`);
  for (const r of refused) console.log('  REFUSED', JSON.stringify(r));
  fs.writeFileSync(path.join(outDir, 'refused.json'), JSON.stringify(refused, null, 1));
  if (RENDER && refused.some((r) => ['FETCH_FAILED', 'POPTY_RESTARTING'].includes(r.code))) { console.log('fetch failures: re-run (library first) before the batch'); return; }
  if (RENDER) fs.writeFileSync(clipsFile, JSON.stringify(clips, null, 1));
  if (!RENDER) return;
  const b = ops(api, changes, clips);
  for (const h of b.held) console.log('  HELD', h.id, h.why);
  fs.writeFileSync(path.join(outDir, 'batch-ops.json'), JSON.stringify(b.ops, null, 1));
  // Popty takes at most 100 ops a request: 3 ops a row (text + two clips), 33 rows a chunk, each chunk dry-run then applied
  for (let i = 0, n = 1; i < b.ops.length; i += 99, n++) {
    const chunk = b.ops.slice(i, i + 99);
    const dry = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: chunk, previewTiles: true });
    console.log(`chunk ${n} dry run ${dry.status} ${dry.body.error || ''} ${dry.body.code || ''} (${chunk.length} ops)`);
    if (dry.status !== 200) { fs.writeFileSync(path.join(outDir, `dry-failed-${n}.json`), JSON.stringify(dry.body, null, 1)); return; }
    if (process.env.APPLY_CONFIRM !== '1') continue;
    const ap = await post(`${POPTY}/api/production/${COURSE}/edit-batch`, { ops: chunk, apply: true });
    fs.writeFileSync(path.join(outDir, `applied-${n}-${ap.body.event_id || 'failed'}.json`), JSON.stringify({ status: ap.status, ops: chunk, response: ap.body }, null, 1));
    console.log(`chunk ${n} APPLIED ${ap.status} event ${ap.body.event_id} ${ap.body.error || ''}`);
    if (ap.status !== 200) return;
  }
  fs.writeFileSync(path.join(outDir, 'held.json'), JSON.stringify(b.held, null, 1));
}
if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { rewrite, plan, zut, ops };
