#!/usr/bin/env node
// cs #206 (Aran, 2026-12-16, from #197 draft-sv2.cjs): DRAFTS ONLY for cym_nv2_for_eng's under-minimum LEGOs. No DB, no course writes, no TTS.
// Inputs (read-only, from Popty's GET /api/production/<course>/seeds):
//   node draft-sv2.cjs <sv2-seeds.json> <nv2-seeds.json> <sv2-reuse.json (output of sv2-under-minimum-reuse)> [belt...]
// Per short LEGO: the reuse moves from #179's rule, then NEW phrases up to >=3 build + >=5 use, written by the
// agent (Opus 5.5) from the "sheet" output (Popty's Claude CLI accounts are not logged in on hetzner-1, 16 Dec),
// each one machine-checked by "apply":
//   - containment: the phrase contains the LEGO's target as whole words (checkWordContainment)
//   - taught vocab: the committed checkVocabViolations (services/course-builder/lib/validation.cjs, the
//     function /api/seed/complete and tools/phrase-gate run), fed the vocab set the route builds
//     (loadTranslationVocab + same-seed siblings: prior seed sentences, prior LEGOs + components, this seed's
//     LEGOs) but assembled from the read-only seeds export, because gate-check.cjs SELECTs from the live DB.
//     "Prior" = seed_number order (the route uses a running order when a course has one; not read here).
//   - no duplicate of an existing basket phrase (target or English) or another draft.
// Rejected drafts show on the next sheet. Checkpoint: one file per LEGO in ops/cs206/drafts/nv2/<lego_id>.json;
// the sheet lists only LEGOs still short, so a restart resumes.
const fs = require('fs');
const path = require('path');
const { normalizeForContainment: N, checkWordContainment } = require('../../services/course-builder/lib/text-normalization.cjs');
const { checkVocabViolations } = require('../../services/course-builder/lib/validation.cjs');
const MIN = { build: 3, use: 5 };
const BELTS = [['White',1,7],['Yellow',8,19],['Orange',20,39],['Green',40,79],['Blue',80,149],['Purple',150,279],['Brown',280,399],['Black',400,1e9]];
const band = (n) => BELTS.find(([, a, b]) => n >= a && n <= b)[0];
const OUT = process.env.NV2_OUT || path.join(__dirname, 'drafts', 'nv2');
// cs #237 fix: the gate was blind to every row outside the LEGO's own basket, so drafts repeated seed sentences,
// other LEGOs and other baskets (White: 13 of 40). Now every Welsh row in the course (seeds, LEGOs, components,
// baskets) and every other kept draft is checked, exact and near (mutation/contraction-insensitive, norm.cjs),
// and 'dal' is banned (Aran 16 Dec).
const NORM = require('../cs237/norm.cjs');
fs.mkdirSync(OUT, { recursive: true });
const [sPath, nPath, rPath, ...onlyBelts] = process.argv.slice(2);
const load = (p) => { const d = JSON.parse(fs.readFileSync(p, 'utf8')); const ls = []; for (const s of d.seeds) for (const l of s.legos || []) ls.push({ ...l, seed_number: l.seed_number ?? s.seed_number }); return { d, ls }; };
const S = load(sPath), NV = load(nPath);
const reuse = JSON.parse(fs.readFileSync(rPath, 'utf8'));
const key = (l) => l.seed_number * 1000 + (l.lego_index || 0);
const words = (t) => N(t).split(/\s+/).filter(Boolean);
const sorted = [...S.ls].sort((a, b) => key(a) - key(b));
const byId = new Map(S.ls.map((l) => [l.lego_id, l]));
const firstKey = new Map(); for (const l of sorted) for (const w of words(l.target_text)) if (!firstKey.has(w)) firstKey.set(w, key(l));
const knownClip = new Set(); for (const l of S.ls) { if (l.known_audio_id) knownClip.add(N(l.known_text)); for (const p of l.basket_phrases) if (p.known_audio_id) knownClip.add(N(p.known_text)); }
for (const s of S.d.seeds) if (s.known_audio_id) knownClip.add(N(s.known_text));
const knownClipList = [...knownClip];
// North by English: new nv2 LEGOs keyed by normalised known text
// South drafts (#197, ops/cs197/drafts/sv2) keyed by English, shown as SD: lines on the sheet
const SD = path.join(__dirname, '..', 'cs197', 'drafts', 'sv2'); const southDrafts = new Map();
if (fs.existsSync(SD)) for (const f of fs.readdirSync(SD)) { const r = JSON.parse(fs.readFileSync(path.join(SD, f), 'utf8')); southDrafts.set(N(r.known), r); }
const northByKnown = new Map(); for (const l of NV.ls) if (l.is_new) { const k = N(l.known_text); if (!northByKnown.has(k)) northByKnown.set(k, l); }
// every recorded sv2 phrase, for register examples
const allPhrases = []; for (const l of sorted) if (l.is_new) for (const p of l.basket_phrases) if (p.phrase_role !== 'component') allPhrases.push({ k: key(l), p });

const courseEx = new Map(), courseNr = new Map();
const addC = (t, id) => { if (!t) return; if (!courseEx.has(NORM.exact(t))) courseEx.set(NORM.exact(t), id); if (!courseNr.has(NORM.near(t))) courseNr.set(NORM.near(t), id); };
for (const s of S.d.seeds) { addC(s.target_text, `seed ${s.seed_number}`); for (const l of s.legos || []) { addC(l.target_text, `LEGO ${l.lego_id}`);
  for (const c of l.components || []) addC(c.target, `component of ${l.lego_id}`); for (const p of l.basket_phrases || []) addC(p.target_text, p.id.split(':')[1]); } }
function draftsElsewhere(exceptId) { const m = new Map(); for (const f of fs.readdirSync(OUT)) { if (!f.endsWith('.json') || f === `${exceptId}.json`) continue;
  const r = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); for (const d of r.drafts || []) m.set(NORM.near(d.target), `draft under ${r.lego_id}`); } return m; }
const vocabCache = new Map();
function vocabFor(seedN) {
  if (vocabCache.has(seedN)) return vocabCache.get(seedN);
  const v = new Set();
  const add = (t) => { if (t) v.add(t.trim()); };
  for (const s of S.d.seeds) {
    if (s.seed_number < seedN) add(s.target_text);
    if (s.seed_number <= seedN) for (const l of s.legos || []) { add(l.target_text); if (l.type === 'M') for (const c of l.components || []) add(c.target); }
  }
  vocabCache.set(seedN, v); return v;
}
function gate(x, cand, seenT, seenK) {
  const fails = [];
  if (!cand.target || !cand.known) return ['empty'];
  if (!checkWordContainment(x.target_text, cand.target)) fails.push(`does not contain the LEGO "${x.target_text}" as whole words`);
  const v = checkVocabViolations([{ target: cand.target }], vocabFor(x.seed_number), 'cym_nv2_for_eng', { seedNumber: x.seed_number });
  if (v.length) fails.push(`untaught: ${v.map((e) => e.unknown).join(', ')}`);
  if (seenT.has(N(cand.target))) fails.push('duplicate Welsh');
  else { const hit = courseEx.get(NORM.exact(cand.target)) || courseNr.get(NORM.near(cand.target)) || (seenT.others && seenT.others.get(NORM.near(cand.target)));
    if (hit) fails.push(`already in the course or drafts (${hit}): reuse it as a move, or write a different phrase`); }
  if (NORM.tokens(cand.target).some((w) => w === 'dal' || w === 'ddal')) fails.push("uses 'dal' (removed, Aran 16 Dec)");
  if (seenK.has(N(cand.known))) fails.push('duplicate English');
  if (!['build', 'use'].includes(cand.role)) fails.push('role must be build or use');
  return fails;
}


const rowsAll = reuse.rows.slice().sort((a, b) => a.seed - b.seed || key(byId.get(a.lego_id)) - key(byId.get(b.lego_id)));
const fileOf = (id) => path.join(OUT, `${id}.json`);
const readRec = (id) => fs.existsSync(fileOf(id)) ? JSON.parse(fs.readFileSync(fileOf(id), 'utf8')) : null;
const needOf = (row, rec) => {
  const kept = rec ? rec.drafts : [], mv = rec ? rec.moves : row.reused;
  return { b: Math.max(0, row.needB - mv.filter((m) => m.role === 'build').length - kept.filter((d) => d.role === 'build').length),
    u: Math.max(0, row.needU - mv.filter((m) => m.role !== 'build').length - kept.filter((d) => d.role === 'use').length) };
};
// SHEET: the context the author (the agent) needs for the next n pending LEGOs of a belt.
function sheet(belt, n) {
  const pend = rowsAll.filter((r) => band(r.seed) === belt).filter((r) => { const rec = readRec(r.lego_id), q = needOf(r, rec); return q.b + q.u > 0 && !(rec && rec.exhausted); }).slice(0, n);
  for (const r of pend) {
    const x = byId.get(r.lego_id), rec = readRec(r.lego_id), q = needOf(r, rec), north = northByKnown.get(N(x.known_text));
    const kn = N(x.known_text);
    console.log(`\n## ${x.lego_id} s${x.seed_number} "${x.target_text}" = "${x.known_text}"  NEED build ${q.b} use ${q.u}`);
    for (const p of x.basket_phrases) if (p.phrase_role !== 'component') console.log(`  [${p.phrase_role[0]}] ${p.target_text} = ${p.known_text}`);
    for (const m of (rec ? rec.moves : r.reused)) console.log(`  [move-${(m.role || "use")[0]}] ${m.target} = ${m.known}`);
    for (const d of (rec ? rec.drafts : [])) console.log(`  [draft-${d.role[0]}] ${d.target} = ${d.known}`);
    if (rec && rec.lastFails) for (const f of rec.lastFails) console.log(`  REJECTED ${f}`);
    if (north) for (const p of north.basket_phrases) if (p.phrase_role !== 'component') console.log(`  S:${p.id.split(':')[1]} ${p.target_text} = ${p.known_text}`);
    const sd = southDrafts.get(kn); if (sd) for (const d of sd.drafts) console.log(`  SD:${d.role[0]} ${d.target} = ${d.known}`);
    const clip = knownClipList.filter((t) => t.includes(kn) && t !== kn).slice(0, 6);
    if (clip.length) console.log(`  EN-clips: ${clip.join(' | ')}`);
  }
  console.log(`\n(${pend.length} shown)`);
}
// APPLY: author's drafts {lego_id: [[role b|u, Welsh, English, northPhraseSuffix|null], ...]} -> gate -> checkpoint.
function apply(file) {
  const inp = JSON.parse(fs.readFileSync(file, 'utf8'));
  const sum = { kept: 0, rejected: 0 };
  for (const [id, list] of Object.entries(inp)) {
    const row = rowsAll.find((r) => r.lego_id === id); if (!row) { console.log(`${id}: not a short LEGO`); continue; }
    const x = byId.get(id), north = northByKnown.get(N(x.known_text));
    const rec = readRec(id) || { lego_id: id, seed: x.seed_number, belt: band(x.seed_number), target: x.target_text, known: x.known_text,
      build: row.build, use: row.use, needB: row.needB, needU: row.needU, south_lego: north ? { lego_id: north.lego_id, target: north.target_text } : null,
      moves: row.reused, drafts: [], rejected: [] };
    const seenT = new Set(), seenK = new Set(); seenT.others = draftsElsewhere(id);
    for (const p of x.basket_phrases) { seenT.add(N(p.target_text)); seenK.add(N(p.known_text)); }
    for (const m of rec.moves) { seenT.add(N(m.target)); seenK.add(N(m.known)); }
    for (const d of rec.drafts) { seenT.add(N(d.target)); seenK.add(N(d.known)); }
    rec.lastFails = [];
    for (const [r0, t, k, nId] of list) {
      if (r0 === 'x') { rec.exhausted = t; continue; } // author: no further natural phrase exists in the taught vocab
      const c = { role: r0 === 'b' ? 'build' : r0 === 'u' ? 'use' : r0, target: t, known: k };
      const q = needOf(row, rec), need = c.role === 'build' ? q.b : q.u;
      const fails = gate(x, c, seenT, seenK);
      if (!fails.length && need <= 0) fails.push(`no ${c.role} slot left`);
      if (fails.length) { rec.rejected.push({ ...c, fails }); rec.lastFails.push(`"${t}" = "${k}": ${fails.join('; ')}`); sum.rejected++; continue; }
      // nId: a South phrase id suffix (S: line) or "SD" = adapted from a #197 South draft for the same English
      const sd = nId === 'SD' ? (southDrafts.get(N(x.known_text))?.drafts || []).find((d) => N(d.known) === N(k)) : null;
      const np = sd ? { id: 'cs197-south-draft', target_text: sd.target, known_text: sd.known } : nId && north ? north.basket_phrases.find((p) => p.id.endsWith(nId)) : null;
      rec.drafts.push({ ...c, adapted_from_south: np ? { id: np.id, target: np.target_text, known: np.known_text } : null, english_has_clip: knownClip.has(N(k)) });
      seenT.add(N(t)); seenK.add(N(k)); sum.kept++;
    }
    const q = needOf(row, rec); rec.unfilled = { build: q.b, use: q.u };
    fs.writeFileSync(fileOf(id), JSON.stringify(rec, null, 1));
    for (const f of rec.lastFails) console.log(`${id} REJECT ${f}`);
    if (q.b + q.u) console.log(`${id} still needs b${q.b} u${q.u}`);
  }
  console.log(JSON.stringify(sum));
}
// STATUS per belt
function status() {
  for (const [b] of BELTS) { const rs = rowsAll.filter((r) => band(r.seed) === b); let need = 0, done = 0, pend = 0, open = 0;
    for (const r of rs) { const rec = readRec(r.lego_id), q = needOf(r, rec); need += r.needB + Math.max(0, r.needU - r.reused.length); done += rec ? rec.drafts.length : 0; if (q.b + q.u && !(rec && rec.exhausted)) pend++; open += q.b + q.u; }
    console.log(`${b}: legos ${rs.length} newNeeded ${need} drafted ${done} pendingLegos ${pend} openSlots ${open}`); }
}
// usage: node draft-sv2.cjs <sv2> <nv2> <reuse> sheet <Belt> [n] | apply <drafts.json> | status
const [mode, a1, a2] = onlyBelts;
if (mode === 'sheet') sheet(a1, Number(a2 || 15)); else if (mode === 'apply') apply(a1); else status();
