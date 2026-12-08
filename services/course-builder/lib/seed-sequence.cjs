'use strict'
/**
 * SEQUENCE — tag the shared English pool against a pair's L1 profile, then order it deterministically
 * (Popty-only plan d/45f826b6 §4 step 4; chain link 3).
 *
 *   tag      → cached model calls, ~25 seeds each: which profile hazards a seed's TARGET rendering shows, which cliffs
 *              it carries, which paradigm slots, how easy it is to understand and to say for this L1, and whether the
 *              target rendering can be grammatical and understood at all (Tom's bar: zero grammar errors, understood).
 *   order    → a pure greedy optimiser (no model, no randomness: same tags → same order). Each position takes the
 *              cheapest remaining seed under: new-word budget, syllable ramp, new-hazard load (one new hazard at a
 *              time, cheaper in short carriers; recycled hazards are practice, not cost), cliff front-loading
 *              (negation, Y/N, copula, past, existential, locative inside R6–R30), paradigm completion, and
 *              combinability (new words that join taught ones — what lets the 4 BUILD + 5 USE floors be met from
 *              earlier LEGOs — and that recur later in the pool). Ties break on pool seed number.
 *
 * Every position keeps its cost terms, so an order is justified line by line. Dropped seeds keep their reason.
 * The output is a canonical list (canonical_seed_lists / canonical_list_seeds), loaded through Popty's
 * /api/canonical-lists routes and assigned per course through canonical_list_assignments.
 */
const stageCache = require('../../shared/stage-cache.cjs')
const { englishSyllables } = require('./language-config.cjs')
const { sides, parseJson } = require('./seed-stages.cjs')
const { CLIFFS } = require('./l1-profile.cjs')

const STAGE_VERSION = 1
const PROMPT_VERSION = 'q1'
const OPTIMISER_VERSION = 'o1'
const BATCH = 25
const PARADIGM_SLOTS = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl', 'can', 'want', 'must', 'will', 'would', 'should', 'may']
/** English words the new-word budget never charges for (articles, the copula forms, basic glue). */
const FREE = new Set(['a', 'an', 'the', 'to', 'of', 'and', 'is', 'are', 'am', 'be', 'it', 's', 't', 'm', 'd', 'll', 're', 've'])

const fill = (text, targetName) => String(text).replace(/\{target\}/g, targetName)
const words = (text) => (String(text).toLowerCase().replace(/[’‘]/g, "'").match(/[a-z]+/g) || []).filter((w) => !FREE.has(w))

function tagPrompt(course, profile, batch) {
  const s = sides(course)
  const hz = [...profile.understanding_hazards, ...profile.pronunciation_hazards].map((h) => `${h.id}: ${h.label}`)
  return [
    `A spoken course teaches ${s.targetName} to ${s.knownName} speakers. Below are candidate English seed sentences.`,
    `For each, picture its natural ${s.targetName} rendering as the sentence the learner must SAY, and tag it for this L1.`,
    '',
    'Hazard ids (from this pair\'s L1 profile):',
    ...hz,
    `Cliff ids: ${CLIFFS.join(', ')}`,
    `Paradigm slots: ${PARADIGM_SLOTS.join(', ')} (persons used as subjects/objects; modals used)`,
    '',
    'For each seed answer {"n": seed number, "hazards": [hazard ids the target sentence shows],',
    ' "cliffs": [cliff ids it carries], "paradigm": [slots], "understand": 1-5 (5 = instantly understood by this learner),',
    ' "say": 1-5 (5 = easy to say for this L1), "grammatical": can the rendering be fully grammatical as a standalone sentence,',
    ' "understood": would a native listener understand it, "note": only when grammatical or understood is false}.',
    '',
    ...batch.map((x) => `${x.n}. ${x.text}`),
    '',
    'Answer with JSON only: {"tags":[…]} — one entry per seed, all seeds.',
  ].join('\n')
}

/** Tag the pool in parallel batches (cached). Returns { [n]: tag }. */
async function tagPool(course, profile, pool, opts = {}) {
  const { targetName } = sides(course)
  const items = pool.map((p) => ({ n: p.seed_number, text: fill(p.source_text, targetName) }))
  const batches = []
  for (let i = 0; i < items.length; i += BATCH) batches.push(items.slice(i, i + BATCH))
  const tags = {}
  const fails = []
  let next = 0
  const worker = async () => {
    while (next < batches.length) {
      const b = batches[next++]
      const spec = { stage: 'sequence-tag', stageVersion: STAGE_VERSION, promptVersion: PROMPT_VERSION, model: opts.model || 'opus',
        input: { course, profile: profile.version, seeds: b }, prompt: tagPrompt(course, profile, b), chatOpts: { timeout: 600000 } }
      try {
        const res = await stageCache.cachedCall(spec, { chat: opts.chat, refresh: opts.refresh })
        for (const t of parseJson(res.text).tags || []) tags[t.n] = t
      } catch (e) { fails.push({ from: b[0].n, to: b[b.length - 1].n, error: e.message }) }
    }
  }
  await Promise.all(Array.from({ length: opts.workers || 10 }, worker))
  return { tags, fails }
}

const budget = (p) => (p <= 10 ? 2 : p <= 30 ? 3 : p <= 100 ? 4 : 6)
const sylRamp = (p) => Math.min(8 + p / 4, 22)
const early = (p) => (p <= 30 ? 1.5 : p <= 100 ? 1 : 0.6)
const r2 = (x) => Math.round(x * 100) / 100

/**
 * Pure, deterministic order. pool: [{seed_number, source_text}], tags: {n: tag}, profile: the L1 profile.
 * Returns { order: [{pos, pool_seed, text, cost, terms, new_words, new_hazards, new_cliffs, new_slots}], dropped, cliffs }.
 */
function optimise(course, profile, pool, tags) {
  const { targetName } = sides(course)
  const weight = {}
  for (const h of [...profile.understanding_hazards, ...profile.pronunciation_hazards]) weight[h.id] = h.weight
  const cliffW = Object.fromEntries(CLIFFS.map((c) => [c, (profile.cliffs[c] || {}).weight || 3]))
  const dropped = []
  let rest = []
  for (const p of pool) {
    const t = tags[p.seed_number]
    const text = fill(p.source_text, targetName)
    if (!t) { dropped.push({ pool_seed: p.seed_number, text, reason: 'untagged' }); continue }
    if (t.grammatical === false || t.understood === false) {
      dropped.push({ pool_seed: p.seed_number, text, reason: t.note || (t.grammatical === false ? 'not grammatical' : 'not understood') }); continue
    }
    rest.push({ n: p.seed_number, text, words: [...new Set(words(text))], syl: englishSyllables(text),
      hazards: [...new Set((t.hazards || []).filter((h) => weight[h]))], cliffs: [...new Set((t.cliffs || []).filter((c) => cliffW[c]))],
      slots: [...new Set((t.paradigm || []).filter((s) => PARADIGM_SLOTS.includes(s)))],
      understand: Number(t.understand) || 3, say: Number(t.say) || 3 })
  }
  const freq = new Map()
  for (const r of rest) for (const w of r.words) freq.set(w, (freq.get(w) || 0) + 1)

  const taught = new Set(), seenHz = new Set(), cliffAt = {}, slots = new Set()
  const order = []
  for (let pos = 1; rest.length; pos++) {
    let best = null
    for (const r of rest) {
      const nw = r.words.filter((w) => !taught.has(w))
      const shared = r.words.length - nw.length
      const nh = r.hazards.filter((h) => !seenHz.has(h))
      const rh = r.hazards.length - nh.length
      const nc = r.cliffs.filter((c) => !cliffAt[c])
      const ns = r.slots.filter((s) => !slots.has(s))
      const e = early(pos)
      const terms = {
        vocab: Math.max(0, nw.length - budget(pos)) * 3 + nw.length * 0.5,
        length: Math.max(0, r.syl - sylRamp(pos)) * 1,
        hazard: (nh.reduce((a, h) => a + weight[h], 0) * (r.syl <= sylRamp(pos) ? 0.7 : 1) + Math.max(0, nh.length - 1) * 3) * e - rh * 0.2,
        cliff: -nc.reduce((a, c) => a + cliffW[c] * (pos >= 6 && pos <= 30 ? 2.5 : pos > 30 ? 1 : 0.3), 0),
        paradigm: -ns.length * 1.5,
        combine: -(Math.min(shared, 4) * 0.4 + nw.reduce((a, w) => a + Math.log(1 + (freq.get(w) || 0)), 0) * 0.3)
          + (pos > 3 && r.words.length && !shared ? 2 : 0),
        ease: ((5 - r.understand) + (5 - r.say)) * e,
      }
      const cost = Object.values(terms).reduce((a, b) => a + b, 0)
      if (!best || cost < best.cost - 1e-9 || (Math.abs(cost - best.cost) <= 1e-9 && r.n < best.r.n)) best = { r, cost, terms, nw, nh, nc, ns }
    }
    const { r } = best
    for (const w of r.words) { taught.add(w); freq.set(w, freq.get(w) - 1) }
    for (const h of r.hazards) seenHz.add(h)
    for (const c of best.nc) cliffAt[c] = pos
    for (const s of r.slots) slots.add(s)
    order.push({ pos, pool_seed: r.n, text: r.text, cost: r2(best.cost),
      terms: Object.fromEntries(Object.entries(best.terms).map(([k, v]) => [k, r2(v)])),
      new_words: best.nw, new_hazards: best.nh, new_cliffs: best.nc, new_slots: best.ns })
    rest = rest.filter((x) => x !== r)
  }
  return { optimiser_version: OPTIMISER_VERSION, order, dropped, cliffs: cliffAt, uncovered_cliffs: CLIFFS.filter((c) => !cliffAt[c]) }
}

module.exports = { STAGE_VERSION, PROMPT_VERSION, OPTIMISER_VERSION, PARADIGM_SLOTS, tagPrompt, tagPool, optimise, fill, words }
