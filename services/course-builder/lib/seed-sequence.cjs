'use strict'
/**
 * SEQUENCE — the learner's path to a FIXED destination (Popty-only plan d/45f826b6 §4 step 4; chain link 3).
 *
 * Tom (2026-12-08 17:32–17:38Z): keep the DESTINATION fixed — the communicative coverage of the 668-seed set across the
 * metagraph's layers (services/shared/metagraph/speakability/tags.json: layer 0–6 × Q/R/S per canonical seed) — and
 * free the PATH per KNOWN language: both the sentences and their order. The first stretch is LEVELS: level 0
 * meta-conversation, level 1 immediate desires, level 2 joining the group conversation (= speakability layers 0–2),
 * each as big as matters. The anchor is the known language, so the path is shared by every target taught from it;
 * the target only makes a lighter adjustment (its pronunciation/understanding hazards).
 *
 * Stages (every model call cached through services/shared/stage-cache.cjs):
 *   KNOWN path (l1-profiles/known/{known}.path.json, committed, shared across targets)
 *     author → one call: the model as TEACHER writes levels 0/1/2 from what a speaker of the known language thinks
 *              and wants to say first (its known profile's habits and first thoughts), each seed in the known language
 *              AND as canonical English (the pivot every target is translated from). A seed may stand in for one
 *              destination seed of the same layer and Q/R/S cell ("replaces") — the destination cell count is kept.
 *     want   → ~25 pool seeds per call: how soon this L1 speaker wants to say each thought, and which habits it serves.
 *   PAIR adjustment (per course)
 *     tag    → ~25 seeds per call over pool + authored: the target rendering's hazards, cliffs, paradigm slots, ease of
 *              understanding/saying for this L1, and Tom's bar (grammatical, understood) — with a repaired canonical
 *              sentence doing the same job when the bar fails, so a failing seed is replaced in its cell, not lost.
 *     order  → pure, deterministic greedy optimiser (same inputs → same order). Phases: level 0 → 1 → 2 authored seeds,
 *              then the destination remainder. Each position takes the cheapest candidate under the known-language
 *              terms (teacher order inside a level, want, layer) and the pair terms at half weight (vocab budget,
 *              syllable ramp, new-hazard load, ease) plus cliff front-loading R6–R30, paradigm completion and
 *              combinability. Every position keeps its cost terms, so an order is justified line by line.
 *   coverage → destination cells (layer × Q/R/S) of the 668 against the path's: any deficit is reported, never hidden.
 */
const fs = require('fs')
const path = require('path')
const stageCache = require('../../shared/stage-cache.cjs')
const { englishSyllables } = require('./language-config.cjs')
const { sides, parseJson } = require('./seed-stages.cjs')
const { CLIFFS, LEVELS, KNOWN_DIR, TEACHER, knownName } = require('./l1-profile.cjs')

const STAGE_VERSION = 2
const AUTHOR_PROMPT_VERSION = 'a1'
const WANT_PROMPT_VERSION = 'w1'
const PROMPT_VERSION = 'q2' // pair tag prompt
const OPTIMISER_VERSION = 'o2'
const BATCH = 25
const PARADIGM_SLOTS = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl', 'can', 'want', 'must', 'will', 'would', 'should', 'may']
/** English words the new-word budget never charges for (articles, the copula forms, basic glue). */
const FREE = new Set(['a', 'an', 'the', 'to', 'of', 'and', 'is', 'are', 'am', 'be', 'it', 's', 't', 'm', 'd', 'll', 're', 've'])
const TAGS_FILE = path.join(__dirname, '..', '..', 'shared', 'metagraph', 'speakability', 'tags.json')

const fill = (text, targetName) => String(text).replace(/\{target\}/g, targetName)
const words = (text) => (String(text).toLowerCase().replace(/[’‘]/g, "'").match(/[a-z]+/g) || []).filter((w) => !FREE.has(w))
const norm = (s) => String(s || '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase()
const r2 = (x) => Math.round(x * 100) / 100

// ── destination ─────────────────────────────────────────────────────────────────────────────────────────────
/** The fixed destination: canonical seed n → { layer, qrs }, and the cell counts (e.g. "1Q": 52). */
function loadDestination() {
  const tags = JSON.parse(fs.readFileSync(TAGS_FILE, 'utf8')).tags
  const cell = {}
  for (const [k, v] of Object.entries(tags)) {
    const m = k.match(/^seeds#S(\d+)$/)
    if (m) cell[Number(m[1])] = { layer: Number(v.layer), qrs: v.qrs }
  }
  const counts = {}
  for (const c of Object.values(cell)) counts[c.layer + c.qrs] = (counts[c.layer + c.qrs] || 0) + 1
  return { cell, counts }
}

async function parallel(items, workers, fn) {
  let next = 0
  await Promise.all(Array.from({ length: Math.min(workers, items.length) }, async () => { while (next < items.length) await fn(items[next++]) }))
}
const batches = (items) => { const out = []; for (let i = 0; i < items.length; i += BATCH) out.push(items.slice(i, i + BATCH)); return out }

// ── known path: author levels 0–2 ───────────────────────────────────────────────────────────────────────────
function authorPrompt(known, kp, pool, dest) {
  const k = knownName(known)
  const byLevel = (lv) => kp.habits.filter((h) => h.level === lv)
  const destLines = (lv) => pool.filter((p) => dest.cell[p.seed_number] && dest.cell[p.seed_number].layer === lv)
    .map((p) => `   ${p.seed_number} [${dest.cell[p.seed_number].qrs}] ${p.source_text}`)
  return [
    TEACHER(k),
    '',
    `Write the FIRST STRETCH of the course path for ${k} speakers — the same path whatever target language they learn.`,
    `Learners think in ${k} and want to say THOSE thoughts as fast as possible. Build the path from what a ${k} speaker`,
    'thinks and wants to say first, not from what was good in English. It runs in three levels, in this order:',
    ...LEVELS.map((l) => `  level ${l.level} (${l.name}): ${l.job}`),
    '',
    `For each level, map the learner's ${k} pragmatics onto the plain way of doing the same job, with the least load.`,
    `Their habits (from their ${k} profile):`,
    ...[0, 1, 2].flatMap((lv) => byLevel(lv).map((h) => `  L${lv} ${h.id}: ${h.l1_forms.join(' / ')} — ${h.job} (frequency ${h.frequency})`)),
    `Things they most want to say first:`,
    ...kp.first_thoughts.map((t) => `  L${t.level} ${t.l1} (${t.en})`),
    '',
    'RULES',
    '- Each level is whatever size matters most for this learner (it may be 6 seeds or 40). Seeds are not precious.',
    '- Order inside a level is the teaching order: the first seeds are very short (2–5 English words) and every next seed',
    '  adds at most 2–3 new words, recycling earlier ones so they can be combined into phrases from the start.',
    `- Every seed is ONE complete, natural, fully grammatical sentence in ${k} AND in English. No fragments, no`,
    '  parentheses, no explanation. Slightly formal is fine; wrong is never fine. A question is a whole question.',
    `- "known" is the sentence as the ${k} speaker thinks it. "english" is the canonical sentence every target is`,
    '  translated from: plain English doing the SAME JOB the way English speakers do it (e.g. a tag habit becomes',
    '  "…, right?" / "…, OK?"), and {target} wherever it names the language being learnt.',
    '- "qrs": Q = asks something, R = responds to someone, S = states something.',
    '- "replaces": at most ONE destination seed number below from the SAME level and SAME Q/R/S whose job your seed now',
    '  does for this learner, or null. The destination\'s coverage is held: everything not replaced is taught later.',
    '',
    'DESTINATION SEEDS AT THESE LEVELS (canonical English; number [Q/R/S] text):',
    ...[0, 1, 2].flatMap((lv) => [`  level ${lv}:`, ...destLines(lv)]),
    '',
    'Answer with JSON only: {"levels":[{"level":0,"size_reason":"one line","seeds":[{"known":"…","english":"…",',
    '"qrs":"Q|R|S","habits":[habit ids],"replaces":n|null,"why":"one line"}]}, {"level":1,…}, {"level":2,…}]}',
  ].join('\n')
}

function wantPrompt(known, kp, batch) {
  const k = knownName(known)
  return [
    TEACHER(k),
    '',
    `Below are canonical course sentences (English; {target} = the language being learnt). For a ${k} speaker, judge each`,
    'as a THOUGHT they want to be able to say: "want" 1–5 (5 = among the first things they want to say, 1 = can wait a',
    `long time), and "habits": which of their ${k} pragmatic habits it serves (ids below, may be empty).`,
    'Habits: ' + kp.habits.map((h) => h.id).join(', '),
    '',
    ...batch.map((x) => `${x.n}. ${x.text}`),
    '',
    'Answer with JSON only: {"tags":[{"n":…,"want":1-5,"habits":[…]}]} — one entry per sentence, all of them.',
  ].join('\n')
}

const pathFile = (known) => path.join(KNOWN_DIR, `${known}.path.json`)
const loadKnownPath = (known) => (fs.existsSync(pathFile(known)) ? JSON.parse(fs.readFileSync(pathFile(known), 'utf8')) : null)

/** Author + want-tag for one known language (cached), written to l1-profiles/known/{known}.path.json. */
async function generateKnownPath(known, kp, pool, opts = {}) {
  const dest = loadDestination()
  const model = opts.model || 'opus'
  const spec = { stage: 'sequence-author', stageVersion: STAGE_VERSION, promptVersion: AUTHOR_PROMPT_VERSION, model,
    input: { known, known_profile: kp.version, pool: stageCache.sha(JSON.stringify(pool.map((p) => [p.seed_number, p.source_text]))) },
    prompt: authorPrompt(known, kp, pool, dest), chatOpts: { timeout: 1200000 } }
  const res = await stageCache.cachedCall(spec, { chat: opts.chat, refresh: opts.refresh })
  const raw = parseJson(res.text)
  const habitIds = new Set(kp.habits.map((h) => h.id))
  const authored = []
  for (const lv of (raw.levels || []).filter((l) => [0, 1, 2].includes(Number(l.level))).sort((a, b) => a.level - b.level)) {
    ;(lv.seeds || []).filter((s) => s && s.known && s.english).forEach((s, i) => {
      const level = Number(lv.level)
      const rep = Number(s.replaces)
      const ok = rep && dest.cell[rep] && dest.cell[rep].layer === level && dest.cell[rep].qrs === s.qrs
      authored.push({ id: `L${level}.${String(i + 1).padStart(2, '0')}`, level, known: String(s.known).trim(),
        english: String(s.english).trim(), qrs: ['Q', 'R', 'S'].includes(s.qrs) ? s.qrs : 'S',
        habits: (s.habits || []).map(String).filter((h) => habitIds.has(h)), replaces: ok ? rep : null, why: s.why || null })
    })
  }
  const sizes = Object.fromEntries((raw.levels || []).map((l) => [l.level, l.size_reason || null]))

  const want = {}
  const fails = []
  await parallel(batches(pool.map((p) => ({ n: p.seed_number, text: p.source_text }))), opts.workers || 10, async (b) => {
    const s2 = { stage: 'sequence-want', stageVersion: STAGE_VERSION, promptVersion: WANT_PROMPT_VERSION, model,
      input: { known, known_profile: kp.version, seeds: b }, prompt: wantPrompt(known, kp, b), chatOpts: { timeout: 600000 } }
    try {
      const r = await stageCache.cachedCall(s2, { chat: opts.chat, refresh: opts.refresh })
      for (const t of parseJson(r.text).tags || []) want[t.n] = [Math.max(1, Math.min(5, Number(t.want) || 3)), (t.habits || []).filter((h) => habitIds.has(h))]
    } catch (e) { fails.push({ from: b[0].n, to: b[b.length - 1].n, error: e.message }) }
  })
  if (fails.length) throw new Error(`want-tagging failed for ${fails.length} batch(es): ${JSON.stringify(fails).slice(0, 300)}`)
  const body = { known_lang: known, known_profile_version: kp.version, author_key: res.key, author_prompt: AUTHOR_PROMPT_VERSION,
    want_prompt: WANT_PROMPT_VERSION, level_sizes: Object.fromEntries([0, 1, 2].map((l) => [l, authored.filter((a) => a.level === l).length])),
    size_reasons: sizes, authored, want }
  const out = { ...body, version: stageCache.sha(stageCache.canonical(body)).slice(0, 12) }
  if (!opts.dryRun) { fs.mkdirSync(KNOWN_DIR, { recursive: true }); fs.writeFileSync(pathFile(known), JSON.stringify(out, null, 1) + '\n') }
  return out
}

/** The known-language original of a path seed, by its canonical English (null for a destination seed). */
function knownOriginal(known, english) {
  const p = loadKnownPath(known)
  if (!p) return null
  const a = p.authored.find((x) => norm(x.english) === norm(english))
  return a ? a.known : null
}

// ── pair adjustment: tag ────────────────────────────────────────────────────────────────────────────────────
function tagPrompt(course, profile, batch) {
  const s = sides(course)
  const hz = [...profile.understanding_hazards, ...profile.pronunciation_hazards].map((h) => `${h.id}: ${h.label}`)
  return [
    `A spoken course teaches ${s.targetName} to ${s.knownName} speakers. Below are canonical English seed sentences.`,
    `For each, picture its natural ${s.targetName} rendering as the sentence the learner must SAY, and tag it for this L1.`,
    '',
    'Hazard ids (from this pair\'s L1 profile):',
    ...hz,
    `Cliff ids: ${CLIFFS.join(', ')}`,
    `Paradigm slots: ${PARADIGM_SLOTS.join(', ')} (persons used as subjects/objects; modals used)`,
    '',
    'For each seed answer {"n": seed id as given, "hazards": [hazard ids the target sentence shows],',
    ' "cliffs": [cliff ids it carries], "paradigm": [slots], "understand": 1-5 (5 = instantly understood by this learner),',
    ' "say": 1-5 (5 = easy to say for this L1), "grammatical": can the rendering be fully grammatical as a standalone sentence,',
    ' "understood": would a native listener understand it,',
    ' "repair": ONLY when grammatical or understood is false — one complete, grammatical canonical English sentence doing the',
    '  same communicative job (keep {target} where the original has it); null otherwise}.',
    '',
    ...batch.map((x) => `${x.n}. ${x.text}`),
    '',
    'Answer with JSON only: {"tags":[…]} — one entry per seed, all seeds.',
  ].join('\n')
}

/** Tag items [{n, text}] in parallel batches (cached). Returns { tags: {n: tag}, fails }. */
async function tagPool(course, profile, items, opts = {}) {
  const tags = {}
  const fails = []
  await parallel(batches(items), opts.workers || 10, async (b) => {
    const spec = { stage: 'sequence-tag', stageVersion: STAGE_VERSION, promptVersion: PROMPT_VERSION, model: opts.model || 'opus',
      input: { course, profile: profile.version, seeds: b }, prompt: tagPrompt(course, profile, b), chatOpts: { timeout: 600000 } }
    try {
      const res = await stageCache.cachedCall(spec, { chat: opts.chat, refresh: opts.refresh })
      for (const t of parseJson(res.text).tags || []) tags[t.n] = t
    } catch (e) { fails.push({ from: b[0].n, to: b[b.length - 1].n, error: e.message }) }
  })
  return { tags, fails }
}

/** What the pair tags: every destination seed plus the known path's authored seeds (ids "L0.01"…). */
function tagItems(pool, kpath) {
  return [...kpath.authored.map((a) => ({ n: a.id, text: a.english })), ...pool.map((p) => ({ n: p.seed_number, text: p.source_text }))]
}

// ── order ───────────────────────────────────────────────────────────────────────────────────────────────────
const budget = (p) => (p <= 10 ? 2 : p <= 30 ? 3 : p <= 100 ? 4 : 6)
const sylRamp = (p) => Math.min(8 + p / 4, 22)
const early = (p) => (p <= 30 ? 1.5 : p <= 100 ? 1 : 0.6)
const PAIR_WEIGHT = 0.5 // the target's adjustment is lighter than the known language's path

/**
 * Pure, deterministic. pool: [{seed_number, source_text}], kpath: the known path, tags: pair tags by id.
 * Returns { order: [{pos, id, kind, level, text, english, known, cost, terms, new_*}], dropped, replaced, coverage, cliffs }.
 */
function optimise(course, profile, kpath, pool, tags, dest = loadDestination()) {
  const { targetName } = sides(course)
  const weight = {}
  for (const h of [...profile.understanding_hazards, ...profile.pronunciation_hazards]) weight[h.id] = h.weight
  const cliffW = Object.fromEntries(CLIFFS.map((c) => [c, (profile.cliffs[c] || {}).weight || 3]))
  const dropped = []
  const replaced = []
  const items = []
  const mk = (base, t, english) => {
    const text = fill(english, targetName)
    return { ...base, english, text, words: [...new Set(words(text))], syl: englishSyllables(text),
      hazards: [...new Set((t.hazards || []).filter((h) => weight[h]))], cliffs: [...new Set((t.cliffs || []).filter((c) => cliffW[c]))],
      slots: [...new Set((t.paradigm || []).filter((s) => PARADIGM_SLOTS.includes(s)))],
      understand: Number(t.understand) || 3, say: Number(t.say) || 3 }
  }
  const fails = (t) => t.grammatical === false || t.understood === false
  kpath.authored.forEach((a, i) => {
    const t = tags[a.id]
    if (!t) return dropped.push({ id: a.id, text: a.english, reason: 'untagged' })
    if (fails(t)) return dropped.push({ id: a.id, text: a.english, reason: 'failed the grammar/understood bar for this target' })
    items.push(mk({ id: a.id, kind: 'authored', level: a.level, cell: a.level + a.qrs, known: a.known, teacher: i,
      replaces: a.replaces }, t, a.english))
  })
  const taken = new Set()
  const replacedBy = {}
  for (const a of items) {
    if (a.replaces && !taken.has(a.replaces)) { taken.add(a.replaces); replacedBy[a.replaces] = a.id }
  }
  for (const p of pool) {
    const c = dest.cell[p.seed_number]
    const cellKey = c ? c.layer + c.qrs : null
    if (replacedBy[p.seed_number]) { replaced.push({ pool_seed: p.seed_number, by: replacedBy[p.seed_number], cell: cellKey }); continue }
    const t = tags[p.seed_number]
    if (!t) { dropped.push({ pool_seed: p.seed_number, text: p.source_text, reason: 'untagged', cell: cellKey }); continue }
    let english = p.source_text
    let repaired = false
    if (fails(t)) {
      if (!t.repair) { dropped.push({ pool_seed: p.seed_number, text: p.source_text, reason: t.note || 'failed the grammar/understood bar, no repair', cell: cellKey }); continue }
      english = String(t.repair).trim(); repaired = true
    }
    const w = (kpath.want || {})[p.seed_number] || [3, []]
    items.push(mk({ id: p.seed_number, kind: 'destination', level: null, cell: cellKey, layer: c ? c.layer : 6, want: w[0],
      repaired, original: repaired ? p.source_text : undefined }, t, english))
  }
  const freq = new Map()
  for (const r of items) for (const w of r.words) freq.set(w, (freq.get(w) || 0) + 1)

  const taught = new Set(), seenHz = new Set(), cliffAt = {}, slots = new Set()
  const order = []
  let pos = 0
  for (const phase of [0, 1, 2, null]) {
    let rest = items.filter((r) => r.level === phase)
    while (rest.length) {
      pos++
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
          teacher: r.kind === 'authored' ? r.teacher * 0.15 : 0,
          want: r.kind === 'destination' ? -(r.want - 3) * 1.2 * e : 0,
          layer: r.kind === 'destination' ? r.layer * (pos <= 200 ? 0.4 : 0.1) : 0,
          vocab: (Math.max(0, nw.length - budget(pos)) * 3 + nw.length * 0.5) * PAIR_WEIGHT,
          length: Math.max(0, r.syl - sylRamp(pos)) * PAIR_WEIGHT,
          hazard: ((nh.reduce((a, h) => a + weight[h], 0) * (r.syl <= sylRamp(pos) ? 0.7 : 1) + Math.max(0, nh.length - 1) * 3) * e - rh * 0.2) * PAIR_WEIGHT,
          cliff: -nc.reduce((a, c) => a + cliffW[c] * (pos >= 6 && pos <= 30 ? 2.5 : pos > 30 ? 1 : 0.3), 0),
          paradigm: -ns.length * 1.5,
          combine: -(Math.min(shared, 4) * 0.4 + nw.reduce((a, w) => a + Math.log(1 + (freq.get(w) || 0)), 0) * 0.3)
            + (pos > 3 && r.words.length && !shared ? 2 : 0),
          ease: ((5 - r.understand) + (5 - r.say)) * e * PAIR_WEIGHT,
        }
        const cost = Object.values(terms).reduce((a, b) => a + b, 0)
        const tie = (x) => (typeof x.id === 'number' ? x.id : -1e6 + x.teacher)
        if (!best || cost < best.cost - 1e-9 || (Math.abs(cost - best.cost) <= 1e-9 && tie(r) < tie(best.r))) best = { r, cost, terms, nw, nh, nc, ns }
      }
      const { r } = best
      for (const w of r.words) { taught.add(w); freq.set(w, freq.get(w) - 1) }
      for (const h of r.hazards) seenHz.add(h)
      for (const c of best.nc) cliffAt[c] = pos
      for (const s of r.slots) slots.add(s)
      order.push({ pos, id: r.id, kind: r.kind, level: r.level, cell: r.cell, text: r.text, english: r.english, known: r.known || null,
        repaired: r.repaired || false, original: r.original, cost: r2(best.cost),
        terms: Object.fromEntries(Object.entries(best.terms).filter(([, v]) => v).map(([k, v]) => [k, r2(v)])),
        new_words: best.nw, new_hazards: best.nh, new_cliffs: best.nc, new_slots: best.ns })
      rest = rest.filter((x) => x !== r)
    }
  }
  // Coverage: the destination's cells against the path's (authored seeds count in their level's cell).
  const have = {}
  for (const o of order) if (o.cell) have[o.cell] = (have[o.cell] || 0) + 1
  const cells = Object.keys(dest.counts).sort()
  const deficits = cells.filter((c) => (have[c] || 0) < dest.counts[c]).map((c) => ({ cell: c, destination: dest.counts[c], path: have[c] || 0 }))
  return { optimiser_version: OPTIMISER_VERSION, order, dropped, replaced,
    coverage: { destination: dest.counts, path: have, deficits, held: !deficits.length },
    cliffs: cliffAt, uncovered_cliffs: CLIFFS.filter((c) => !cliffAt[c]) }
}

module.exports = { STAGE_VERSION, AUTHOR_PROMPT_VERSION, WANT_PROMPT_VERSION, PROMPT_VERSION, OPTIMISER_VERSION, PARADIGM_SLOTS,
  loadDestination, authorPrompt, wantPrompt, generateKnownPath, loadKnownPath, knownOriginal, tagPrompt, tagPool, tagItems,
  optimise, fill, words }
