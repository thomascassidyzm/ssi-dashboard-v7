/**
 * PHRASE GATE — the real /api/seed/complete gates, replayed read-only over a
 * GENERATED phrase set, as a callable function.
 *
 * WHY THIS FILE EXISTS. Tom's ruling on A-294 (2026-08-28): "What we should be
 * doing is making sure that we do have the gate on these, so they can't even
 * come to me without having passed the gate conditions, whatever ones we kept,
 * as well as have the new scoring." A precondition is a machine check the
 * generator cannot route around — not a line in a prompt asking a model to be
 * careful. This module is that machine check, and it is COMMITTED: the earlier
 * replay lived at scripts/v3-verify/check-gates.cjs, and `scripts/` is
 * gitignored, so it existed only as an untracked file in one worktree. A
 * precondition that exists in one worktree is not a precondition.
 *
 * WHAT IT REPLAYS. services/course-builder/routes/seed-complete.cjs,
 * section-by-section, using that route's own library functions rather than
 * re-implementations — bareLego, buildUseFloors, containment, vocab,
 * buildRecombination, zut, knownSide. That route is the reference for argument
 * order, vocab scoping and what counts as a failure; read it before changing
 * this file. Two deliberate differences, both stated rather than hidden:
 *   - the live route escalates a 3rd-strike buildRecombination failure to Opus
 *     for a re-roll. Here a failure is reported as a failure; the RETRY lives
 *     one level up, in the door, where it can regenerate the whole set.
 *   - the tokenizer-blindness detection that wraps the known-side check in the
 *     live route (known-side-script.cjs) is not replayed.
 *
 * PLUS ONE GATE THE LIVE ROUTE DOES NOT HAVE: buildCountSpec. Tom, same ruling —
 * "three or four build phrases, just to give a sense of ... LEGO plus one
 * previous, LEGO plus two previous". The shared validator's floor stays at 3
 * (lowering it would let thin sets through elsewhere in the estate); this is a
 * v3-door spec check that a generated set actually obeys the new count.
 *
 * READ-ONLY. No writes, no LLM calls, no TTS. It SELECTs prior LEGOs and seeds.
 */

const { isChinese } = require('../../services/course-builder/lib/language-config.cjs');
const {
  extractVocab, normalizeForContainment, checkWordContainment,
} = require('../../services/course-builder/lib/text-normalization.cjs');
const {
  checkBuildUsePhrases, partitionBareLegoPhrases,
} = require('../../services/course-builder/lib/phrase-structure.cjs');
const {
  checkVocabViolations, checkBuildRecombination, checkPhraseZUT,
  checkKnownSide, isKnownVocabBreach, loadPairContract, compileKnownContract,
  stemKnownGloss, tokenizeKnown,
} = require('../../services/course-builder/lib/validation.cjs');
const { courseFamily } = require('../../services/course-builder/lib/course-family.cjs');
// Kai's deu_for_eng separable-verb ruling (2026-09-21): the containment and vocab
// gates ask this module where a split or joined verb is admitted; the taught
// seed carries one extra gate, separableContrast. Everything else is untouched.
const {
  phraseContainsLego, checkSeparableContainment, checkSeparableContrast, checkSeparableLegoShape,
} = require('../../services/course-builder/lib/separable-verbs.cjs');
const { loadRunningOrder, filterSeedsBefore, orderKey } = require('../../services/shared/running-order.cjs');

/** Tom's BUILD count, 2026-08-28. Four is the target; three is accepted. */
const BUILD_MIN = 3;
const BUILD_MAX = 4;

const GATE_NAMES = [
  'bareLego', 'buildCountSpec', 'buildUseFloors', 'containment',
  'vocab', 'buildRecombination', 'zut', 'knownSide', 'separableContrast',
];

// ─── Known-side seed context ────────────────────────────────────────────
// buildKnownSideSeedCtx is route-local in seed-complete.cjs, so this is a
// faithful copy: same DB read, same stem/carrier/construction position maps.
// Running order (job #949) as in the route: "seed" is the POSITION, checked at ctx.atSeed.
async function buildKnownSideSeedCtx(supabase, courseCode, currentSeed, currentLegos, contract) {
  const order = await loadRunningOrder(supabase, courseCode);
  const atSeed = orderKey(order, currentSeed);
  const prior = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await filterSeedsBefore(supabase.from('course_legos')
      .select('target_text,known_text,components,seed_number')
      .eq('course_code', courseCode), order, currentSeed)
      .order('seed_number').order('lego_index').range(from, from + 999);
    if (error) throw new Error(error.message);
    prior.push(...(order ? data.map(l => ({ ...l, seed_number: orderKey(order, l.seed_number) })) : data));
    if (data.length < 1000) break;
  }
  const cur = (currentLegos || []).map(l => ({
    target_text: l.target, known_text: l.known, components: l.components || [], seed_number: atSeed,
  }));
  const all = [...prior, ...cur];
  const stemFirstPos = new Map();
  const addStem = (s, seed) => { const k = stemKnownGloss(s); if (!k) return; if (!stemFirstPos.has(k) || stemFirstPos.get(k) > seed) stemFirstPos.set(k, seed); };
  for (const l of all) {
    for (const t of tokenizeKnown(l.known_text)) addStem(t, l.seed_number);
    for (const c of l.components || []) for (const t of tokenizeKnown(c.known)) addStem(t, l.seed_number);
  }
  const carrierSeed = (carrier) => {
    let min = Infinity;
    for (const l of all) {
      const hit = l.target_text === carrier || (l.components || []).some(c => c.target === carrier);
      if (hit && l.seed_number < min) min = l.seed_number;
    }
    return min;
  };
  for (const [carrier, syns] of Object.entries(contract.glossSynonyms || {})) {
    const seed = carrierSeed(carrier);
    if (seed < Infinity) for (const syn of syns) addStem(syn, seed);
  }
  const consPos = {};
  for (const con of contract.constructions || []) {
    consPos[con.id] = con.cluster ? (contract.clusterSeeds?.[con.cluster] ?? contract.clusterRounds?.[con.cluster] ?? Infinity) : carrierSeed(con.carrier);
  }
  const unitPos = (contract.glossUnits || []).map(u => ({ phrase: u.phrase, pos: carrierSeed(u.carrier) }));
  return { ...compileKnownContract(contract), stemFirstPos, consPos, unitPos, atSeed };
}

// ─── Vocab, scoped exactly as seed-complete.cjs scopes it ────────────────
// "Prior" = earlier in the running order when the course has one (job #949), as vocab-cache does.
async function loadTranslationVocab(supabase, courseCode, upToSeedNumber) {
  const chinese = isChinese(courseCode);
  const vocabSet = new Set();
  const order = await loadRunningOrder(supabase, courseCode);

  const { data: seeds } = await filterSeedsBefore(supabase.from('course_seeds')
    .select('target_text').eq('course_code', courseCode), order, upToSeedNumber)
    .not('target_text', 'is', null);
  for (const seed of seeds || []) extractVocab(seed.target_text, chinese).forEach(v => vocabSet.add(v));

  const { data: legos } = await filterSeedsBefore(supabase.from('course_legos')
    .select('target_text, type, components').eq('course_code', courseCode), order, upToSeedNumber)
    .order('seed_number').order('lego_index');
  for (const lego of legos || []) {
    extractVocab(lego.target_text, chinese).forEach(v => vocabSet.add(v));
    if (lego.type === 'M' && lego.components) {
      for (const c of lego.components) extractVocab(c.target, chinese).forEach(v => vocabSet.add(v));
    }
  }
  return vocabSet;
}

// EARLIER siblings only. seed-complete.cjs sorts a seed's LEGOs by idx and
// accumulates vocab as it goes "so an L2 phrase cannot use L3's vocab" (canon P2:
// never a later sibling, no forward references). This replay used to fold in
// EVERY sibling of the seed, so v3 passed ita_for_eng S0190L01 "ti dispiace se ti
// faccio" phrases built on "domande" — L02 of the same seed, not yet taught
// (job #906, 2026-09-30).
async function loadSameSeedSiblingVocab(supabase, courseCode, seedNumber, chinese, legoIndex) {
  const vocab = new Set();
  const { data: siblingLegos } = await supabase.from('course_legos')
    .select('lego_index, target_text, type, components').eq('course_code', courseCode).eq('seed_number', seedNumber);
  for (const sl of siblingLegos || []) {
    if (legoIndex != null && !(sl.lego_index < legoIndex)) continue;
    extractVocab(sl.target_text, chinese).forEach(v => vocab.add(v));
    if (sl.type === 'M' && sl.components) {
      for (const c of sl.components) extractVocab(c.target, chinese).forEach(v => vocab.add(v));
    }
  }
  return vocab;
}

/**
 * One context per course_code — pair-contract, known language, and the per-seed
 * caches. Hold it across a run; a fresh one per LEGO would re-read the whole
 * prior-LEGO table each time.
 */
/** The seed's target text, cached per seed on the course ctx. */
async function seedTargetOf(supabase, courseCode, seedNumber, ctx) {
  ctx.seedTargetCache = ctx.seedTargetCache || new Map();
  if (ctx.seedTargetCache.has(seedNumber)) return ctx.seedTargetCache.get(seedNumber);
  const { data } = await supabase.from('course_seeds').select('target_text')
    .eq('course_code', courseCode).eq('seed_number', seedNumber).maybeSingle();
  const t = data ? data.target_text : null;
  ctx.seedTargetCache.set(seedNumber, t);
  return t;
}

// seedLegos (phrase v4 door, cs #728): the requested seed's own LEGOs that are NOT saved yet,
// [{seed_number, lego_index, known, target, components?}], already checked by the door to lie in
// that seed and to sit BEFORE the LEGO asked about. They count exactly as saved earlier siblings
// would (canon P2: earlier siblings only, never a later one). Absent = the old behaviour, unchanged.
function makeCourseCtx(supabase, courseCode, { seedLegos = null } = {}) {
  const knownLang = courseCode.replace(/_v\d+$/, '').split('_for_')[1];
  return {
    supabase,
    knownLang,
    contract: loadPairContract(courseCode),
    vocabCache: new Map(),
    knownCtxCache: new Map(),
    seedLegos: Array.isArray(seedLegos) && seedLegos.length ? seedLegos : null,
  };
}

/** The unsaved same-seed LEGOs a caller supplied that are EARLIER than legoIndex. Pure. */
function suppliedEarlierSiblings(ctx, seedNumber, legoIndex) {
  return (ctx.seedLegos || []).filter((l) => Number(l.seed_number) === Number(seedNumber) && Number(l.lego_index) < Number(legoIndex));
}

/**
 * Run every gate over ONE generated LEGO set.
 *
 * @param {object} entry {courseCode, seedNumber, legoIndex, legoId, legoKnown,
 *                        legoTarget, components?, seedTarget?, phrases:[{role,known,target}]}
 *                       — or {build:[], use:[]} instead of `phrases`.
 *                       `seedTarget` is the seed's own sentence: the live route
 *                       (seed-complete.cjs, extraTexts) lets it lend the split
 *                       pieces of a separable verb it realises — seed 618 is the
 *                       only place "fühlt" is heard, in the seed itself — so a
 *                       replay without it is stricter than the gate it replays.
 * @param {object} ctx   from makeCourseCtx
 * @returns {object} {overallPass, failingGates:[], gates:{}}
 */
async function checkPhraseSet(entry, ctx) {
  const { courseCode, seedNumber, legoIndex, legoId, legoKnown, legoTarget } = entry;
  const supabase = ctx.supabase;
  const chinese = isChinese(courseCode);
  const build = entry.phrases ? entry.phrases.filter(p => p.role === 'build') : (entry.build || []);
  const use = entry.phrases ? entry.phrases.filter(p => p.role === 'use') : (entry.use || []);

  const gates = {};
  const failingGates = [];
  const fail = (name, detail) => { gates[name] = { pass: false, ...detail }; failingGates.push(name); };
  const pass = (name, detail) => { gates[name] = { pass: true, ...(detail || {}) }; };

  // ── bare-LEGO ban ──
  const buildBare = partitionBareLegoPhrases(build, legoTarget);
  const useBare = partitionBareLegoPhrases(use, legoTarget);
  const bareCount = buildBare.bare.length + useBare.bare.length;
  if (bareCount > 0) {
    fail('bareLego', {
      dropped: bareCount,
      detail: `${buildBare.bare.length} bare BUILD + ${useBare.bare.length} bare USE row(s) are copies of the LEGO itself and teach nothing`,
    });
  } else pass('bareLego');

  // ── BUILD count spec (Tom 2026-08-28): three or four, never five ──
  if (build.length < BUILD_MIN || build.length > BUILD_MAX) {
    fail('buildCountSpec', {
      build: build.length,
      required: `${BUILD_MIN}-${BUILD_MAX}`,
      detail: build.length > BUILD_MAX
        ? `${build.length} BUILD phrases — BUILD is a sense of the pattern, not coverage; write ${BUILD_MAX}`
        : `${build.length} BUILD phrases — below the ${BUILD_MIN} the validator itself requires`,
    });
  } else pass('buildCountSpec', { build: build.length });

  // ── BUILD/USE floors ──
  const buResult = checkBuildUsePhrases({ idx: legoIndex, build, use, target: legoTarget }, courseCode, seedNumber);
  if (!buResult.valid) fail('buildUseFloors', { error: buResult.error, details: buResult.details });
  else pass('buildUseFloors', { details: buResult.details });

  // ── LEGO containment (seed-complete.cjs §3) ──
  {
    const legoTargetNorm = normalizeForContainment(legoTarget);
    const baseline = (lt, pt) => (chinese
      ? normalizeForContainment(pt).includes(legoTargetNorm)
      : checkWordContainment(lt, pt));
    // Under the deu_for_eng ruling a separable verb may be realised split or
    // joined where the seed position permits; elsewhere `baseline` decides.
    const verdicts = [...build, ...use].map(p => ({
      p, v: checkSeparableContainment({ courseCode, seedNumber, legoTarget, phraseTarget: p.target, baseline }),
    }));
    const containmentFails = verdicts.filter(x => !x.v.pass);
    if (containmentFails.length > 0) {
      fail('containment', {
        failing: containmentFails.length,
        examples: containmentFails.slice(0, 3).map(x => x.p.target),
        reasons: containmentFails.slice(0, 3).map(x => x.v.reason).filter(Boolean),
      });
    } else pass('containment');
  }

  // ── separable-verb contrast (Kai 2026-09-21, clause 4): only at the taught seed ──
  {
    const c = checkSeparableContrast(courseCode, seedNumber, legoTarget, [...build, ...use]);
    if (c.checked && !c.pass) fail('separableContrast', c);
    else if (c.checked) pass('separableContrast', c);
  }
  // Clause 8, reported not gated: a separable-verb LEGO introduced split.
  const separableLegoShape = checkSeparableLegoShape(courseCode, seedNumber, legoTarget);

  // ── vocab set: prior seeds + EARLIER siblings of this seed + this LEGO's own ──
  // Cached per seed AND lego: the sibling cut depends on this LEGO's index.
  const vocabKey = `${seedNumber}:${legoIndex}`;
  const vocabSet = ctx.vocabCache.get(vocabKey) || await (async () => {
    const v = await loadTranslationVocab(supabase, courseCode, seedNumber);
    const sib = await loadSameSeedSiblingVocab(supabase, courseCode, seedNumber, chinese, legoIndex);
    sib.forEach(w => v.add(w));
    // a proposed seed not yet in the DB: earlier entries of this run fold in (below)
    for (const [idx, words] of (ctx.foldedBySeed?.get(seedNumber) || new Map())) {
      if (idx < legoIndex) words.forEach(w => v.add(w));
    }
    // the caller's unsaved earlier siblings (seed_legos on the v4 door), counted as saved ones are
    for (const sl of suppliedEarlierSiblings(ctx, seedNumber, legoIndex)) {
      extractVocab(sl.target, chinese).forEach(w => v.add(w));
      for (const c of sl.components || []) extractVocab(c.target, chinese).forEach(w => v.add(w));
    }
    ctx.vocabCache.set(vocabKey, v);
    return v;
  })();

  // Snapshot BEFORE this LEGO's own vocab is folded in — the anti-template gate
  // needs "previously introduced", not "including this LEGO".
  const priorVocab = new Set(vocabSet);
  const withLego = new Set(vocabSet);
  extractVocab(legoTarget, chinese).forEach(v => withLego.add(v));
  // Fold in so a LATER entry in the same seed sees it as an earlier LEGO,
  // matching seed-complete.cjs's in-order accumulation — and only a later one.
  ctx.foldedBySeed = ctx.foldedBySeed || new Map();
  if (!ctx.foldedBySeed.has(seedNumber)) ctx.foldedBySeed.set(seedNumber, new Map());
  ctx.foldedBySeed.get(seedNumber).set(legoIndex, new Set(withLego));
  for (const [k, v] of ctx.vocabCache) {
    const [s, i] = String(k).split(':').map(Number);
    if (s === seedNumber && i > legoIndex) withLego.forEach(w => v.add(w));
  }

  {
    const allPhrases = [...build, ...use];
    // The seed's own target is a heard text: seed-complete.cjs passes it as
    // extraTexts on the v3 path, and the separable-verb augmentation derives the
    // finite piece of a split verb from it ("stimme" from "Ich stimme dem zu").
    // Without it this replay refused the seed-83 basket the ruling describes.
    const seedTarget = entry.seedTarget || await seedTargetOf(supabase, courseCode, seedNumber, ctx);
    const violations = allPhrases.length
      ? checkVocabViolations(allPhrases, withLego, courseCode, { seedNumber, extraTexts: seedTarget ? [seedTarget] : [] })
      : [];
    if (violations.length > 0) fail('vocab', { violations: violations.slice(0, 5), total: violations.length });
    else pass('vocab', { vocabSize: withLego.size });
  }

  // ── BUILD anti-template / recombination ──
  {
    const gate = checkBuildRecombination({ idx: legoIndex, target: legoTarget, build, use }, courseCode, seedNumber, priorVocab);
    if (!gate.valid) fail('buildRecombination', { rejects: gate.rejects, recombining: gate.recombining, required: gate.required });
    else pass('buildRecombination', { recombining: gate.recombining, required: gate.required });
  }

  // ── phrase-level ZUT against prior seeds ──
  {
    const allPhrases = [...build, ...use].filter(p => p.known && p.target);
    // sector-helix §5b: a segment is its own course code but one course to the
    // learner, so the gate sees the whole family. Null for every course today.
    const collisions = allPhrases.length
      ? await checkPhraseZUT(supabase, courseCode, allPhrases, seedNumber,
                             { family: await courseFamily(supabase, courseCode) })
      : [];
    if (collisions.length > 0) fail('zut', { collisions: collisions.slice(0, 5), total: collisions.length });
    else pass('zut');
  }

  // ── known-side reconstructability ──
  {
    const contract = ctx.contract;
    const contractUsable = contract && (!contract.known_lang || contract.known_lang === ctx.knownLang);
    if (!contractUsable) {
      gates.knownSide = { pass: null, unchecked: true, reason: contract ? 'contract known_lang mismatch' : 'no pair-contract found' };
    } else {
      const knownCtx = ctx.knownCtxCache.get(seedNumber) || await (async () => {
        // Same-seed siblings count as given English, exactly as their target
        // vocab counts above: a live /seed/complete submits the whole seed, so
        // "together" (S0133L03) is known to the phrases of S0133L01. Without this
        // the replay flagged sibling words as breaches.
        const { data: sibs } = await supabase.from('course_legos').select('lego_index,known_text,target_text,components')
          .eq('course_code', courseCode).eq('seed_number', seedNumber);
        const current = [{ known: legoKnown, target: legoTarget, components: entry.components }];
        for (const s of sibs || []) if (s.lego_index !== legoIndex) current.push({ known: s.known_text, target: s.target_text, components: s.components });
        const savedIdx = new Set((sibs || []).map(s => Number(s.lego_index)));
        for (const sl of suppliedEarlierSiblings(ctx, seedNumber, legoIndex)) {
          if (!savedIdx.has(Number(sl.lego_index))) current.push({ known: sl.known, target: sl.target, components: sl.components || [] });
        }
        const c = await buildKnownSideSeedCtx(supabase, courseCode, seedNumber, current, contract);
        ctx.knownCtxCache.set(seedNumber, c);
        return c;
      })();
      const breaches = [];
      const advisories = [];
      for (const phrase of [...build, ...use]) {
        if (!phrase.known) continue;
        for (const p of checkKnownSide(phrase.known, knownCtx.atSeed ?? seedNumber, knownCtx)) {
          (isKnownVocabBreach(p) ? breaches : advisories).push({ known: phrase.known, target: phrase.target, problem: p });
        }
      }
      if (breaches.length > 0) fail('knownSide', { breaches: breaches.slice(0, 5), total: breaches.length, advisories: advisories.length });
      else pass('knownSide', { advisories: advisories.length });
    }
  }

  const overallPass = failingGates.length === 0 && gates.knownSide.pass !== false;

  return {
    legoId: legoId || `S${String(seedNumber).padStart(4, '0')}L${String(legoIndex).padStart(2, '0')}`,
    courseCode, seedNumber, legoIndex, legoKnown, legoTarget,
    buildCount: build.length, useCount: use.length,
    overallPass, failingGates, gates,
    ...(separableLegoShape ? { separableLegoShape } : {}),
  };
}

/**
 * A one-line, human-readable reason per failing gate — this is what gets fed
 * back into a regeneration retry, so it has to name the offending phrase.
 */
function failureFeedback(result) {
  const lines = [];
  for (const name of result.failingGates || []) {
    const g = result.gates[name] || {};
    switch (name) {
      case 'buildCountSpec':
        lines.push(`buildCountSpec: ${g.detail}`); break;
      case 'knownSide':
        lines.push(`knownSide: ${g.total} phrase(s) use English the learner has not been given. ${(g.breaches || []).map(b => `"${b.known}" (${b.problem})`).join('; ')}`); break;
      case 'vocab':
        lines.push(`vocab: ${g.total} phrase(s) use target words not yet introduced: ${JSON.stringify(g.violations)}`); break;
      case 'zut':
        lines.push(`zut: ${g.total} phrase(s) collide with an existing known->target mapping: ${JSON.stringify(g.collisions)}`); break;
      case 'containment':
        lines.push(`containment: ${g.failing} phrase(s) do not contain the LEGO's target: ${(g.examples || []).join(' | ')}${(g.reasons || []).length ? ` — ${g.reasons.join('; ')}` : ''}`); break;
      case 'separableContrast':
        lines.push(`separableContrast: this is the seed where the German split is taught — the set has ${g.split} split and ${g.joined} joined realisation(s) of ${(g.verbs || []).join(', ')}; write at least ${g.required} of EACH, very short`); break;
      case 'bareLego':
        lines.push(`bareLego: ${g.detail}`); break;
      case 'buildUseFloors':
        lines.push(`buildUseFloors: ${g.error}`); break;
      case 'buildRecombination':
        lines.push(`buildRecombination: only ${g.recombining} of the BUILD phrases recombine with previously-taught material (${g.required} required)`); break;
      default:
        lines.push(`${name}: failed`);
    }
  }
  return lines;
}

module.exports = {
  GATE_NAMES, BUILD_MIN, BUILD_MAX,
  makeCourseCtx, checkPhraseSet, failureFeedback,
  // exported for read-only replays (tools/phrase-gate/separable-dry-run.cjs)
  loadTranslationVocab, loadSameSeedSiblingVocab,
};
