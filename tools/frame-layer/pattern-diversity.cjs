#!/usr/bin/env node
/**
 * Pattern diversity of a phrase basket — the metric that supersedes
 * edges-per-syllable (which counted spending, not minting, and tied the good
 * and bad sets at 0.081 vs 0.083).
 *
 * SPEC PROVENANCE. The axes are Tom's, from the 2026-08-29 sitting: "pattern
 * diversity of the walk — positions (initial/medial/final), distinct neighbours
 * per side, junction diversity — weighted toward the pair's expensive mapping
 * class, floors per axis." Everything below marked [SPEC:worker] is my
 * definition of an under-specified part, made so it could be implemented.
 *
 * [SPEC:worker] Five axes, each normalised to 0..1, each with a floor:
 *   FRAME   distinct pattern-id sets fired by the phrase's MATRIX CLAUSE, over
 *           the number of distinct frames this basket COULD have exercised —
 *           min(phrase count, frames this course has attested by this seed).
 *           A fixed absolute denominator is unfair under a per-LEGO availability
 *           window: LEGO 1 of an early seed has a tiny pool, LEGO 4 of seed 600
 *           has almost the whole language, and dividing both by phrase count
 *           marks the early basket down for a poverty it did not choose. Scoring
 *           against what was instantiable makes a thin basket at seed 12 and a
 *           thin basket at seed 600 read the same. Where the pool is richer than
 *           the basket is long — every late seed — the denominator is the phrase
 *           count and this is exactly the old behaviour.
 *           Measured on the MATRIX CLAUSE, not the whole string, because
 *           swapping the tail of a phrase does not change the frame the LEGO is
 *           being taught in. This is what the first version of this file got
 *           wrong: whole-string matching scored the known-bad seed-600 basket
 *           0.62 and passed it, because its nine identical matrix clauses carried
 *           nine different tails.
 *   POS     distinct positions of the LEGO within its phrase (initial/medial/final) / 3
 *   NEIGH   (distinct left neighbours + distinct right neighbours) / (2 * phrases)
 *   JUNCT   distinct (leftNeighbour → rightNeighbour) junction pairs / phrase count
 *   SPLIT   fraction of the seed's applicable structural splits that the basket
 *           actually crosses. An outcome counts only if it appears in a clause
 *           in at least two distinct shapes — meeting one half of the split in a
 *           single copied clause is not teaching it.
 * Score = weighted mean, weights biased to the axis that carries the pair's
 * expensive mapping class: for a SPLIT pair (spa) FRAME is weighted double,
 * because a split lives in the frame, not in the words around the LEGO.
 * Floors [SPEC:worker]: FRAME >= 0.34, POS >= 0.34, NEIGH >= 0.30, JUNCT >= 0.50,
 * SPLIT >= 1.00 when the seed carries a split at all (crossing it is the seed's
 * teaching job; a basket that misses it has not taught the seed).
 * A basket that misses any floor FAILS regardless of its score — a high score on
 * three axes must not buy a set that stamps one shape nine times.
 *
 * THE UNIT IS THE LEGO BASKET, NOT THE SEED. Tom's ruling, 2026-08-29: "a SEED
 * is invisible to a learner, so they have no idea how much work is being done by
 * a SEED, the unit of learning for the learner is the LEGO, and the unit of
 * practice is the PHRASE." So one LEGO, one basket, one set of floors. `score()`
 * scores ONE basket; `scoreBaskets()` splits a seed's phrases by lego_index and
 * scores each independently. A seed passes only if EVERY basket under it passes.
 * The seed-level composite is context and must never be the thing that decides:
 * averaging four baskets lets three healthy ones carry a thin fourth, which on a
 * single-LEGO seed like 600 is invisible and on a four-LEGO seed like 599 is a
 * silent wrong answer.
 *
 * Usage: node tools/frame-layer/pattern-diversity.cjs spa_for_eng 599
 *        require(...).score(phrases, {lego, splits})          // one basket
 *        require(...).scoreBaskets(phrases, {legos, job})     // a whole seed
 */
const PATTERNS = require('./patterns.cjs');

/**
 * THE MERGED MATCHER LIST. `frameSig` used to see the 31 seed frames only, so a
 * basket that put the LEGO into a greeting, a bare polar response and a thanks
 * produced the SAME signature three times ("∅") and read as one shape. Adding
 * the 12 D-frames is what lets the conversational register register at all.
 *
 * P-frames stay FIRST so a signature that fires no D-frame is byte-identical to
 * what this file produced before — every existing reading is preserved, and a
 * signature only ever grows a suffix.
 *
 * X-frames are deliberately absent: an exchange spans a turn boundary and
 * cannot be matched against one phrase. A generator reaches them through their
 * `sentence_projection`.
 */
const { allSentenceMatchers, D_CODEX } = require('./dialogue-patterns.cjs');
const MERGED = allSentenceMatchers();
const { carries, ensureSplitsTagged } = require('./split-matchers.cjs');
const { ensureTagged, knownLanguageName } = require('./frame-tagger.cjs');

/** Lower-case word tokens: letters a-z, digits and apostrophes; everything else separates. Plumbing, not classification. */
const KEEP = new Set("abcdefghijklmnopqrstuvwxyz0123456789'");
const WORD = (s) => [...String(s || '').toLowerCase()].map(ch => (KEEP.has(ch) ? ch : ' ')).join('').split(' ').filter(Boolean);

/**
 * The matrix clause: everything before the connective that opens the first
 * subordinate or coordinate clause. WHERE that is, is judged by a Haiku-family
 * model (clause-cut.cjs, cached per text); it used to be the first match of a
 * subordinator regex, which also cut "bread and butter" and "that man".
 */
const { ensureCut, splitAtCut } = require('./clause-cut.cjs');
function matrixClause(known) {
  return splitAtCut(known).matrix.trim() || String(known || '');
}

/**
 * `matchers` defaults to the merged list. It is an argument, not a constant, so
 * a caller comparing before/after (or scoring a corpus that predates the
 * dialogue inventory) can hand in `PATTERNS` and get exactly the old reading.
 */
function frameSig(known, matchers = MERGED) {
  const ids = matchers.filter(p => p.test(known)).map(p => p.id);
  return ids.join('+') || '∅';
}

/**
 * Tag everything score/scoreBaskets/frameSig will read (frame-tagger.cjs; a
 * model classifies, Tom 2026-10-07): P- and D-frames on every phrase's KNOWN
 * text and on its matrix clause (declaration.cjs claim-checks the clause),
 * split outcomes on its TARGET text. Cached per text; cheap to call twice.
 */
async function prepareScoring(phrases, { course = 'spa_for_eng', ...opts } = {}) {
  const texts = (phrases || []).filter(p => p && String(p.known_text || '').trim()).map(p => p.known_text);
  await ensureCut(texts, opts);   // the matrix clause is cut by the model before it is tagged
  const known = [];
  for (const t of texts) known.push(t, matrixClause(t));
  const knownLanguage = knownLanguageName(course);
  await ensureTagged(known, { ...opts, knownLanguage });
  await ensureTagged(known, { ...opts, knownLanguage, codex: D_CODEX });
  await ensureSplitsTagged(course, (phrases || []).map(p => p && p.target_text), opts);
}

/** Where does the LEGO sit, and what are its immediate neighbours? */
// Target-side words for locate()'s 'target' step: WORD keeps a-z only, which shreds "hľadáš" and drops
// Japanese/Korean entirely. Intl.Segmenter splits any script (dictionary-based for CJK). Plumbing, not classification.
const SEGMENTER = new Intl.Segmenter('und', { granularity: 'word' });
const TARGET_WORD = (s) => [...SEGMENTER.segment(String(s || '').toLowerCase())].filter(x => x.isWordLike).map(x => x.segment);

function walk(known, lego, tokens = WORD) {
  const w = tokens(known), l = tokens(lego);
  let at = -1;
  for (let i = 0; i + l.length <= w.length; i++) if (l.every((x, j) => w[i + j] === x)) { at = i; break; }
  if (at === -1) return { pos: 'absent', left: null, right: null };
  const left = at === 0 ? '^' : w[at - 1];
  const right = at + l.length >= w.length ? '$' : w[at + l.length];
  const pos = at === 0 ? 'initial' : (at + l.length >= w.length ? 'final' : 'medial');
  return { pos, left, right };
}

/**
 * FIND THE LEGO EVEN WHEN THE ENGLISH BENDS (cs #937 → #957, 1 Dec 2026; scope confirmed by Tom's Watson
 * 00:02Z). walk() finds the LEGO only by its literal English, but one target form covers several English
 * surfaces: Slovak "čo hľadáš" is "what are you looking for" AND "what you're looking for"; Japanese and
 * Korean move and drop English words wholesale. Those phrases scored "LEGO absent" and dragged POS/NEIGH/JUNCT
 * down (held-phrase share where the English LEGO was not found: slk 14%, jpn 37%, kor 45%). The floors are
 * unchanged; only the finding is. In order:
 *   1. 'known'  — the LEGO's English, literally, as before;
 *   2. 'tile'   — the phrase's own tile for THIS LEGO id (the generator's record of which English words
 *                 realise the LEGO in this phrase), found literally in the English;
 *   3. 'target' — the LEGO's target chunk in the target text; position and neighbours are then read on the
 *                 target side and the neighbours are kept apart ('t:' prefix) so they never merge with English ones.
 * A phrase none of these finds is still 'absent'.
 */
function locate(p, { lego, legoTarget = null, legoId = null }) {
  const w = walk(p.known_text, lego);
  if (w.pos !== 'absent') return { ...w, located_by: 'known' };
  const id = legoId ? String(legoId).split(':').pop() : null;
  for (const t of (id && Array.isArray(p.tiles) ? p.tiles : [])) {
    if (!t || !t.known || String(t.legoId || '') !== id) continue;
    const tw = walk(p.known_text, t.known);
    if (tw.pos !== 'absent') return { ...tw, located_by: 'tile' };
  }
  if (legoTarget && p.target_text) {
    const tw = walk(p.target_text, legoTarget, TARGET_WORD);
    if (tw.pos !== 'absent') {
      const tag = (x) => (x === '^' || x === '$' ? x : `t:${x}`);
      return { pos: tw.pos, left: tag(tw.left), right: tag(tw.right), located_by: 'target' };
    }
    const un = walkUnspaced(p.target_text, legoTarget);
    if (un) return { ...un, located_by: 'target' };
  }
  return { ...w, located_by: null };
}

/**
 * UNSPACED SCRIPTS (cs #960). The segmenter cuts Japanese by dictionary and in context, so the LEGO's
 * own words need not line up with the phrase's: くれたら segments as くれ|たら inside 書いてくれたら, and the
 * word walk above misses it (hold store: 26 jpn phrases in 2 baskets, S489 L4 くれなかったら, S501 L3 くれたら).
 * Only when neither text has a space, the chunk is found as a substring and its neighbours are the
 * segmenter's words either side of it, 't:'-prefixed like the step above. Spaced scripts never reach this,
 * so "na" can never match inside "nabídka". It only turns an 'absent' into a found LEGO, so no axis can fall.
 */
const hasSpace = (s) => [...String(s)].some(ch => ch.trim() === '');
function walkUnspaced(target, legoTarget) {
  const t = String(target || '').toLowerCase().trim(), l = String(legoTarget || '').toLowerCase().trim();
  if (!t || !l || hasSpace(t) || hasSpace(l)) return null;
  const at = t.indexOf(l);
  if (at === -1) return null;
  const before = TARGET_WORD(t.slice(0, at)), after = TARGET_WORD(t.slice(at + l.length));
  return { pos: !before.length ? 'initial' : (!after.length ? 'final' : 'medial'),
           left: before.length ? `t:${before[before.length - 1]}` : '^',
           right: after.length ? `t:${after[0]}` : '$' };
}

/**
 * VARIETY FLAGS, NOT BLOCKS (cs #344, Kai 14 Dec 12:36Z: "some legos just don't allow for much variety - if
 * that happens, we can flag it to look at it, but it doesn't need to block"). FRAME / POS / NEIGH / JUNCT
 * shortfalls are reported as `variety_flags` and never make `pass` false; only SPLIT (the seed's teaching job)
 * still blocks. Floors one notch lower than before (frame 0.34→0.25, neigh 0.30→0.25, junct 0.50→0.40; pos
 * stays 0.34 because one notch lower is "any one position", i.e. no floor). POS/NEIGH/JUNCT are measured on
 * BOTH the known prompt and the target text and the better side counts (English articles and word order
 * fooled the English-only reading: Hindi held sets pass 42/50 on the target side). NEIGH and JUNCT divide by
 * min(n, VARIETY_N_CAP), so the bar stops rising past 8 phrases — writing more phrases is never punished.
 */
const FLOORS = { frame: 0.25, pos: 0.34, neigh: 0.25, junct: 0.40, split: 1.0 };
const VARIETY_AXES = ['frame', 'pos', 'neigh', 'junct'];
/**
 * FLAG BAND, THEN BLOCK (cs #344 correction, Kai 14 Dec 12:38Z: "I don't mind it blocking sometimes!").
 * Between BLOCK_FLOORS and FLOORS a set is accepted and flagged; below BLOCK_FLOORS it is genuinely
 * repetitive and blocks as before. With n >= 8 (the capped denominator): FRAME < 0.15 is one matrix shape
 * stamped across the basket; NEIGH < 0.15 is two or fewer distinct words touching the LEGO on either side;
 * JUNCT < 0.25 is one junction repeated. POS has no "far below" (one position is 0.33), so it only flags.
 */
const BLOCK_FLOORS = { frame: 0.15, neigh: 0.15, junct: 0.25 };
const VARIETY_N_CAP = 8;

/** POS/NEIGH/JUNCT of one side's walks. Pure. */
function walkAxes(walks, n) {
  const poss = new Set(), lefts = new Set(), rights = new Set(), juncts = new Set();
  for (const w of walks) {
    if (w.pos !== 'absent') { poss.add(w.pos); juncts.add(`${w.left}→${w.right}`); }
    if (w.left) lefts.add(w.left); if (w.right) rights.add(w.right);
  }
  const d = Math.max(1, Math.min(n, VARIETY_N_CAP));
  return { pos: poss.size / 3, neigh: Math.min(1, (lefts.size + rights.size) / (2 * d)), junct: Math.min(1, juncts.size / d), positions: [...poss] };
}

/**
 * Split crossing. `split` = { id, name, outcomes: [{form, outcome, codex}] }.
 *
 * [SPEC:worker] An outcome is CARRIED by a phrase when the model tagged its
 * target text with that outcome (split-matchers.cjs `carries`, a cache lookup). The split counts as CROSSED only when every outcome is carried by at
 * least two DISTINCT known-side skeletons — first three words of the matrix
 * clause, plus first three words of whatever follows the subordinator. One
 * skeleton means the learner met that half of the split in exactly one shape,
 * which is the tail-swap failure written as a number. `crossed_weak` reports the
 * laxer test (each outcome present at least once) so the two can be compared.
 */
const first3 = (t) => WORD(t).slice(0, 3).join(' ');
function skeleton(known) {
  const { matrix, connective, rest } = splitAtCut(known);
  return connective ? `${first3(matrix)} | ${connective.toLowerCase()} ${first3(rest)}` : `${first3(known)} |`;
}

function crossesSplit(phrases, split) {
  const hit = split.outcomes.map(o => {
    const matches = phrases.filter(p => carries(o, p.target_text));
    const skeletons = [...new Set(matches.map(p => skeleton(p.known_text)))];
    return { form: o.form, phrases: matches.length, distinct_skeletons: skeletons.length, skeletons };
  });
  return { id: split.id, name: split.name, outcomes: hit,
           crossed_weak: hit.every(h => h.phrases > 0),
           crossed: hit.every(h => h.distinct_skeletons >= 2) };
}

/**
 * COMPONENT ROWS ARE NOT PRACTICE. They are per-sentence literal tiling glosses,
 * skipped at runtime and never reviewed, and an M-LEGO's own components by
 * definition do not contain the whole M-LEGO ("been" does not contain "been
 * happy"). Scoring them as practice phrases inflated POS above 1.0 by counting
 * "absent" as a fourth position. They are carried through for display and
 * excluded from every axis.
 */
const isPractice = (p) => p.phrase_role !== 'component';

/**
 * `instantiableFrames` is now the size of the §3 POOL — seed frames this course
 * has attested PLUS pod frames whose fixed material this basket owns — where it
 * used to be `attestedFrames(...).size` alone. The denominator therefore rises
 * exactly where the conversational register becomes reachable, which is early,
 * because "yes"/"no"/"thank you"/"please" are cut early in essentially every
 * pair.
 *
 * THE CONSEQUENCE IS FACED, NOT SOFTENED. Early baskets score LOWER against the
 * bigger pool. That is the design working: an early basket that stamps nine
 * statements reads as thin because it IS thin against what the corpus attests.
 * The floors below are unchanged at 0.34 etc. on purpose — per-band relaxation
 * is a later decision on lab evidence, not a calibration made here to keep the
 * numbers looking nice. Late baskets are untouched: `min(phrase count, pool)`
 * already caps at the phrase count long before the pool runs out.
 */
function score(all, { lego, legoTarget = null, legoId = null, expensiveClass = 'SPLIT', splits = [], instantiableFrames = null, matchers = MERGED } = {}) {
  const phrases = (all || []).filter(isPractice);
  const n = phrases.length;
  if (!n) return null;
  const sigs = new Set();
  const detail = phrases.map(p => {
    let s;
    try { s = frameSig(matrixClause(p.known_text), matchers); } catch (e) { s = null; } // untagged: frame unknown, never a block
    const w = locate(p, { lego, legoTarget, legoId });
    // the target side, read on its own: the LEGO's target chunk in the target text (cs #344)
    const t = legoTarget && p.target_text ? (walk(p.target_text, legoTarget, TARGET_WORD).pos !== 'absent'
      ? walk(p.target_text, legoTarget, TARGET_WORD) : (walkUnspaced(p.target_text, legoTarget) || { pos: 'absent', left: null, right: null }))
      : { pos: 'absent', left: null, right: null };
    if (s != null) sigs.add(s);
    return { ...p, frame: s, ...w, target_walk: t };
  });
  // the ceiling this basket could actually reach: you cannot exercise more
  // distinct frames than you have phrases, or than the course has attested.
  const frameCeiling = Math.max(1, Math.min(n, instantiableFrames == null ? n : instantiableFrames));
  const knownSide = walkAxes(detail, n);
  const targetSide = walkAxes(detail.map(d => d.target_walk), n);
  // A phrase the tagger has not seen is left out of FRAME, never counted against it (no model call here).
  const tagged = detail.filter(d => d.frame != null).length;
  const frameUnknown = tagged < n;
  const axes = {
    frame: !tagged ? 1 : Math.min(1, sigs.size / Math.max(1, Math.min(tagged, frameCeiling))),
    pos: Math.max(knownSide.pos, targetSide.pos),
    neigh: Math.max(knownSide.neigh, targetSide.neigh),
    junct: Math.max(knownSide.junct, targetSide.junct),
  };
  const poss = new Set([...knownSide.positions]);
  const splitReport = splits.map(sp => crossesSplit(phrases, sp));
  axes.split = splits.length ? splitReport.filter(s => s.crossed).length / splits.length : 1;
  // [SPEC:worker] weight the axis the pair's expensive class lives in
  const W = expensiveClass === 'SPLIT' ? { frame: 2, pos: 1, neigh: 1, junct: 1, split: 3 }
          : expensiveClass === 'INVERSION' ? { frame: 1, pos: 2, neigh: 1, junct: 1, split: 2 }
          : { frame: 1, pos: 1, neigh: 1, junct: 2, split: 2 };
  const tw = Object.values(W).reduce((a, b) => a + b, 0);
  const composite = Object.entries(axes).reduce((a, [k, v]) => a + v * W[k], 0) / tw;
  const floorFails = Object.entries(FLOORS)
    .filter(([k, f]) => (k !== 'split' || splits.length) && axes[k] < f).map(([k]) => k);
  const tooThin = (k) => BLOCK_FLOORS[k] != null && axes[k] < BLOCK_FLOORS[k];
  const varietyFlags = floorFails.filter(k => VARIETY_AXES.includes(k) && !tooThin(k));
  const blocking = floorFails.filter(k => !VARIETY_AXES.includes(k) || tooThin(k));
  return {
    phrase_count: n, components_excluded: (all || []).length - n,
    frame_ceiling: frameCeiling, instantiable_frames: instantiableFrames,
    lego_absent: detail.filter(d => d.pos === 'absent').length,
    located_by: detail.reduce((a, d) => { const k = d.located_by || 'absent'; a[k] = (a[k] || 0) + 1; return a; }, {}),
    distinct_frames: sigs.size, positions: [...poss], axes, weights: W,
    composite: +composite.toFixed(3), floors: FLOORS, floor_failures: blocking, splits: splitReport,
    // flagged for a person to look at, never a refusal and never a retry (cs #344)
    variety_flags: varietyFlags, flagged: varietyFlags.length > 0, frame_unknown: frameUnknown,
    sides: { known: knownSide, target: targetSide },
    pass: blocking.length === 0, detail,
  };
}

/**
 * Split a seed's phrases into one basket per LEGO and score each on its own.
 *
 * Grouping key is `lego_index`, NOT `lego_id`: lego_id is null on every one of
 * spa_for_eng's 16,328 phrase rows (0 populated; 17,909 of 849,445 estate-wide),
 * whereas lego_index is populated on every row and is the field the deterministic
 * phrase id itself is built from (spa_for_eng:S0599L01B03 → lego_index 1).
 *
 * Phrases whose lego_index matches no lego of this seed are returned as an
 * `unattributed` basket: scored for information, EXCLUDED from the seed verdict.
 * A row nobody can attribute is a data question, not a quality failure, and it
 * must not be able to fail a basket that is actually fine.
 *
 * Each basket is given only the split sides ITS OWN lego admits (from the derived
 * job) — asking the "to drive" basket to cross a conditional split it has nothing
 * to do with would be the per-seed error in a new costume.
 */
function scoreBaskets(phrases, { legos = [], job = null, expensiveClass = 'SPLIT', instantiableFrames = null, matchers = MERGED } = {}) {
  const { splitsForBasket } = require('./derive-seed-job.cjs');
  const byIndex = new Map();
  for (const p of phrases || []) {
    const k = p.lego_index == null ? null : +p.lego_index;
    if (!byIndex.has(k)) byIndex.set(k, []);
    byIndex.get(k).push(p);
  }
  const known = new Set(legos.map(l => +l.lego_index));
  const baskets = legos.map(l => {
    const idx = +l.lego_index;
    const mine = withIds(byIndex.get(idx) || [], idx);
    const splits = job ? splitsForBasket(job, idx) : [];
    return { lego_index: idx, lego: l, splits, phrases: mine,
             score: score(mine, { lego: l.known_text, legoTarget: l.target_text || null, legoId: l.lego_id || l.id || null, splits, expensiveClass, instantiableFrames, matchers }) };
  });
  const strays = [...byIndex.entries()].filter(([k]) => k === null || !known.has(k)).flatMap(([, v]) => v);
  const unattributed = strays.length
    ? { phrases: withIds(strays, 0), score: score(withIds(strays, 0), { lego: '', splits: [], expensiveClass, instantiableFrames, matchers }) }
    : null;
  const scored = baskets.filter(b => b.score);
  return {
    baskets, unattributed,
    // context only — never the pass/fail
    seed_composite: scored.length ? +(scored.reduce((a, b) => a + b.score.composite, 0) / scored.length).toFixed(3) : null,
    seed_pass: baskets.length > 0 && baskets.every(b => b.score && b.score.pass),
    failing_baskets: baskets.filter(b => !b.score || !b.score.pass)
      .map(b => ({ lego_index: b.lego_index, lego: b.lego.known_text,
                   floors: b.score ? b.score.floor_failures : ['no phrases'] })),
  };
}

/**
 * LAB-SIDE PHRASE IDS. `L01-3` = the third phrase in the first lego's basket.
 * PER-INSTANCE, not a permalink: regenerate the basket and the same id points at
 * a different phrase. Nothing is written to the database and no production
 * schema is touched — course_practice_phrases has no phrase_id column and gains
 * none. (Live rows DO carry a real deterministic id in their primary key,
 * "spa_for_eng:S0599L01B03"; where present it is passed through as `db_id` for
 * display, but the short id is what a verdict points at.)
 */
function withIds(phrases, legoIndex) {
  return [...phrases].sort(sortForId).map((p, i) => ({
    ...p, lab_id: `L${String(legoIndex).padStart(2, '0')}-${i + 1}`, db_id: p.id || null,
  }));
}
const ID_ROLE = { component: 0, build: 1, use: 2 };
const sortForId = (a, b) => (ID_ROLE[a.phrase_role] ?? 9) - (ID_ROLE[b.phrase_role] ?? 9)
  || ((a.position ?? 0) - (b.position ?? 0));

module.exports = {
  locate, score, scoreBaskets, prepareScoring, withIds, frameSig, walk, matrixClause, skeleton, crossesSplit, FLOORS, BLOCK_FLOORS, VARIETY_AXES, VARIETY_N_CAP, MERGED };

if (require.main === module) {
  require('dotenv').config({ quiet: true });
  const { createClient } = require('@supabase/supabase-js');
  const { loadCorpus } = require('./corpus.cjs');
  const { deriveJob } = require('./derive-seed-job.cjs');
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  const [course = 'spa_for_eng', seed = '599'] = process.argv.slice(2);
  (async () => {
    const { seedRow, ownLegos, priorSeeds, priorLegos, priorComponents, phrases } = await loadCorpus(sb, course, +seed);
    const { prepareJob } = require('./derive-seed-job.cjs');
    await prepareJob({ course, seedRow, ownLegos, priorSeeds });
    await prepareScoring(phrases, { course });
    const job = deriveJob({ course, seedRow, ownLegos, priorSeeds, priorLegos, priorComponents });
    const { attestedFrames, availableVocab, instantiableFrameSet } = require('./availability.cjs');
    // The denominator is now the POOL, per basket — but the CLI scores a whole
    // seed at once, so it uses the widest window of the seed (its last lego),
    // which is the same window the generator's base vocabulary is built from.
    const vocab = availableVocab({ legos: priorLegos.concat(ownLegos), components: priorComponents,
                                   seed: seedRow.seed_number, legoIndex: null });
    const pool = instantiableFrameSet({ vocab, priorSeeds, seedRow });
    const attestedOnly = attestedFrames(priorSeeds, seedRow).size;
    const r = scoreBaskets(phrases, { legos: ownLegos, job, instantiableFrames: pool.length });
    const before = scoreBaskets(phrases, { legos: ownLegos, job,
      instantiableFrames: attestedOnly, matchers: PATTERNS });
    console.log(`${course} seed ${seed} — ${seedRow.known_text}`);
    console.log(`FRAME pool: ${attestedOnly} seed-attested → ${pool.length} instantiable ` +
      `(+${pool.filter(p => p.provenance === 'pod').length} pod: ${pool.filter(p => p.provenance === 'pod').map(p => p.id).join(' ') || 'none'})`);
    console.log(`JOB: ${job.verdict} — ${job.sentence}\n`);
    for (const b of r.baskets) {
      const s = b.score;
      console.log(`— L${String(b.lego_index).padStart(2, '0')} "${b.lego.known_text}" / "${b.lego.target_text}"  ${b.phrases.length} phrases`);
      if (!s) { console.log('   no phrases'); continue; }
      console.log(`   ${Object.entries(s.axes).map(([k, v]) => `${k} ${v.toFixed(3)}`).join('  ')}`);
      const b0 = before.baskets.find(x => x.lego_index === b.lego_index);
      console.log(`   composite ${s.composite}  ${s.pass ? 'PASS' : 'FAIL: ' + s.floor_failures.join(', ')}`
        + (b0 && b0.score ? `   [before this change: frame ${b0.score.axes.frame.toFixed(3)}, composite ${b0.score.composite}, ${b0.score.pass ? 'PASS' : 'FAIL'}]` : ''));
      b.phrases.forEach(d => console.log(`     ${d.lab_id.padEnd(7)} ${d.phrase_role.padEnd(9)} ${d.known_text}`));
    }
    if (r.unattributed) console.log(`\nUNATTRIBUTED (not gating): ${r.unattributed.phrases.length} phrase(s)`);
    console.log(`\nSEED: ${r.seed_pass ? 'PASS — every basket passes' : 'FAIL — ' + r.failing_baskets.map(f => `L${String(f.lego_index).padStart(2, '0')} (${f.floors.join(', ')})`).join(', ')}`);
    console.log(`seed composite (context only, never the verdict): ${r.seed_composite}`);
  })().catch(e => { console.error(e.message); process.exit(1); });
}
