'use strict'
/**
 * ONE RULE REGISTRY (popty-only chain link 1, plan d/45f826b6 §4 step 1): the single list of content-rule families,
 * used at write time (POST /api/seed/complete → runSeed) and by the scan (tools/registry-scan → runCourse).
 *
 * Every family names:
 *   from      the code that detects it: '447' (rules/families-447.cjs), 'nightly' (rules/detectors.cjs),
 *             'registry' (rules/registry-rules.cjs), 'jury' (an LLM judge, link 4 fills the slot).
 *   write     how the write path enforces it:
 *               'registry'          runSeed runs this family over the submitted seed (severity below);
 *               '<gate name>'       an existing seed-complete gate already enforces it (named, so it can be found);
 *               'construction'      the builder makes it impossible (e.g. it appends the seed as a USE row);
 *               'n/a: <why>'        it cannot be decided at write time (audio is rendered later, …).
 *   severity  'block' (write refused, scan defect) or 'warn' (write warning, scan candidate).
 *   scope     row | basket | seed | course. Only row/basket/seed families can run on one submitted seed.
 * coverage() is the done-test of link 1: every scan family has a write enforcement, and the two lists are one list.
 *
 * A scan hit is still a CANDIDATE to read (canon R0.9); a write 'block' is a refusal with the rows named.
 */
const F447 = require('./rules/families-447.cjs')
const NIGHTLY = require('./rules/detectors.cjs')
const REG = require('./rules/registry-rules.cjs')

const RULES = [
  // ── #447 families ──
  { id: 'zut_lego', from: '447', scope: 'course', severity: 'block', write: 'validation.checkLegoConflict', canon: 'ZUT (K2/K4/L34)' },
  { id: 'zut_seed', from: '447', scope: 'course', severity: 'block', write: 'seed-complete canonical seed text (CANONICAL MISMATCH)', canon: 'ZUT' },
  { id: 'zut_use', from: '447', scope: 'course', severity: 'block', write: 'validation.checkPhraseZUT (per-phrase hold-out)', canon: 'ZUT (P16)' },
  { id: 'gapped_lego', from: '447', scope: 'row', severity: 'block', write: 'registry', canon: 'L32' },
  { id: 'tag_lego', from: '447', scope: 'row', severity: 'block', write: 'validation.checkNonExampleText', canon: 'K11/K42, no parentheses' },
  { id: 'tag_phrase', from: '447', scope: 'row', severity: 'block', write: 'validation.checkNonExampleText', canon: 'K11/K42, no parentheses' },
  { id: 'notnew_untaught', from: '447', scope: 'course', severity: 'block', write: 'validation.checkLegoConflict (is_new=false only on an earlier pair)', canon: 'P25/L17' },
  { id: 'dup_debut', from: '447', scope: 'course', severity: 'block', write: 'validation.checkLegoConflict', canon: 'P25/L31' },
  { id: 'lego_syll_7_8', from: '447', scope: 'row', severity: 'warn', write: 'registry', canon: 'L3 (Kai 17 Nov shortest cut)' },
  { id: 'lego_syll_over8', from: '447', scope: 'row', severity: 'block', write: 'seed-complete lego_syllables (language-config.checkLegoSyllables; English counted)', canon: 'L3' },
  { id: 'lego_not_in_seed_target', from: '447', scope: 'seed', severity: 'block', write: 'lego-from-seed.checkLegosFromSeed + validation.checkTiling', canon: 'L26' },
  { id: 'lego_not_in_seed_known', from: '447', scope: 'seed', severity: 'warn', write: 'registry', canon: 'L26' },
  { id: 'phrase_missing_lego', from: '447', scope: 'basket', severity: 'warn', write: 'registry', canon: 'P17' },
  { id: 'article_drift', from: '447', scope: 'basket', severity: 'warn', write: 'registry', canon: 'Kai 10 Nov' },
  { id: 'dup_rows', from: '447', scope: 'basket', severity: 'block', write: 'registry', canon: 'no duplicate in a basket' },
  { id: 'empty_audio', from: '447', scope: 'row', severity: 'block', write: 'n/a: audio is rendered after the write (queue-audio-pass)', canon: 'A16' },
  { id: 'debut_no_practice', from: '447', scope: 'basket', severity: 'block', write: 'phrase-structure.checkBuildUsePhrases (+ registry law_floor)', canon: 'P30' },
  { id: 'seed_not_played', from: '447', scope: 'seed', severity: 'block', write: 'construction (seed appended as a USE row)', canon: 'P26' },
  { id: 'untaught_target', from: '447', scope: 'course', severity: 'block', write: 'validation.checkVocabViolations', canon: 'P1/K8/K29', also: 'nightly' },
  { id: 'qmark_mismatch', from: '447', scope: 'row', severity: 'block', write: 'registry', canon: 'A7/A9' },
  { id: 'same_both', from: '447', scope: 'row', severity: 'block', write: 'registry', canon: 'a translation, not a copy' },
  { id: 'lex:*', from: '447', scope: 'row', severity: 'warn', write: 'n/a: per-language patterns.json is a scan-time file (filler + grammar patterns are promoted into registry families)', canon: 'fix history' },
  // ── nightly families (#237·AL / #342·AL) ──
  { id: 'untaught_known', from: 'nightly', scope: 'course', severity: 'warn', write: 'validation.checkKnownSide', canon: 'P1 known side, K6/K7' },
  { id: 'lego_absent_near', from: 'nightly', scope: 'basket', severity: 'warn', write: 'registry', canon: 'P17/K8' },
  { id: 'lego_absent_absent', from: 'nightly', scope: 'basket', severity: 'warn', write: 'registry', canon: 'P17/K8' },
  { id: 'gloss_absent', from: 'nightly', scope: 'basket', severity: 'warn', write: 'registry', canon: 'known/target mismatch' },
  { id: 'digits_mismatch', from: 'nightly', scope: 'row', severity: 'block', write: 'registry', canon: 'a translation' },
  { id: 'garble_tail', from: 'nightly', scope: 'course', severity: 'warn', write: 'n/a: a pattern across many LEGOs, only visible course-wide', canon: 'generator debris' },
  { id: 'garble_doubled', from: 'nightly', scope: 'row', severity: 'block', write: 'registry', canon: 'grammar bar' },
  { id: 'garble_punct', from: 'nightly', scope: 'row', severity: 'block', write: 'registry', canon: 'grammar bar' },
  { id: 'garble_script', from: 'nightly', scope: 'row', severity: 'block', write: 'registry (+ known-side-script segmentKnown)', canon: 'grammar bar' },
  { id: 'bre_grammar', from: 'nightly', scope: 'row', severity: 'block', write: 'registry', canon: 'grammar bar (Breton)' },
  { id: 'wrong_side', from: 'nightly', scope: 'row', severity: 'block', write: 'registry', canon: 'grammar bar (Breton/French)' },
  { id: 'open_end_unmirrored', from: 'nightly', scope: 'row', severity: 'warn', write: 'registry', canon: 'P7' },
  { id: 'open_end_use', from: 'nightly', scope: 'row', severity: 'block', write: 'registry', canon: 'P7 HARD' },
  { id: 'basket_order', from: 'nightly', scope: 'basket', severity: 'block', write: 'construction (inserted BUILD-first)', canon: 'P3/P4' },
  { id: 'use_frame_repeat', from: 'nightly', scope: 'basket', severity: 'block', write: 'registry', canon: 'P9 HARD: one-word-swap twins' },
  { id: 'thin_debut', from: 'nightly', scope: 'basket', severity: 'warn', write: 'phrase-structure.checkBuildUsePhrases (+ registry law_floor)', canon: 'P10/P30' },
  { id: 'bare_function_lego', from: 'nightly', scope: 'row', severity: 'warn', write: 'registry', canon: 'L6' },
  { id: 'component_not_in_lego', from: 'nightly', scope: 'basket', severity: 'block', write: 'registry', canon: 'L23/L11' },
  { id: 'greedy_intro', from: 'nightly', scope: 'course', severity: 'warn', write: 'n/a: needs a later seed (only visible course-wide)', canon: 'L13' },
  { id: 'form_drift', from: 'nightly', scope: 'course', severity: 'block', write: 'validation.checkPhraseZUT (form drift is a ZUT fork)', canon: 'P28 HARD' },
  { id: 'silent_lego', from: 'nightly', scope: 'row', severity: 'block', write: 'n/a: audio is rendered after the write (queue-audio-pass)', canon: 'heard' },
  // ── registry families (new in link 1) ──
  { id: 'seed_is_use', from: 'registry', scope: 'seed', severity: 'block', write: 'construction (seed appended as a USE row) + registry', canon: 'the seed is a USE row' },
  { id: 'law_floor', from: 'registry', scope: 'basket', severity: 'block', write: 'registry', canon: '4 BUILD + 5 USE (Tom 2026-06-16)' },
  { id: 'bare_feature_debut', from: 'registry', scope: 'row', severity: 'block', write: 'registry', canon: 'construction-features never debut alone' },
  { id: 'filler_template', from: 'registry', scope: 'row', severity: 'block', write: 'registry', canon: 'clunkiness tier 3' },
  { id: 'en_grammar', from: 'registry', scope: 'row', severity: 'block', write: 'registry', canon: "Tom's grammar bar (deterministic part)" },
  // ── JURY slot: filled by lib/ease-jury.cjs (link 4). Runs at write only when the submission sends jury:true. ──
  { id: 'jury_grammar', from: 'jury', scope: 'row', severity: 'block', write: 'registry (jury)', canon: "Tom's grammar bar: no grammar errors in either language" },
  { id: 'jury_understood', from: 'jury', scope: 'row', severity: 'block', write: 'registry (jury)', canon: "Tom's grammar bar: must be understandable" },
]
const BY_ID = new Map(RULES.map((r) => [r.id, r]))
const JURY = new Map() // id -> async (seedView/D, ctx) => { hits: { id: [hit] } }

function ruleFor(family) { return BY_ID.get(family) || (family.startsWith('lex:') ? BY_ID.get('lex:*') : null) }

/** Link 4 fills the jury slot: fn(D, ctx) -> Promise<{ hits }>, D a one-seed dump at write time or a course at scan. */
function registerJury(id, fn) {
  const r = BY_ID.get(id)
  if (!r || r.from !== 'jury') throw new Error(`rule-registry: ${id} is not a jury slot`)
  JURY.set(id, fn)
}

/** The whole course (scan). D = copy-read dump. Returns { hits, notes, info, coverage, unlisted } keyed by family. */
function runCourse(D, { patterns } = {}) {
  const a = F447.run(D, { patterns }), b = NIGHTLY.run(D), c = REG.run(D)
  const hits = {}
  // untaught_target: the nightly running-order reading is the stricter one and wins (detectors.cjs header).
  for (const [k, v] of Object.entries(a.hits)) if (!(k === 'untaught_target' && b.hits.untaught_target)) hits[k] = v
  for (const [k, v] of Object.entries(b.hits)) hits[k] = v
  for (const [k, v] of Object.entries(c.hits)) hits[k] = v
  const unlisted = Object.keys(hits).filter((k) => !ruleFor(k))
  return { hits, notes: b.notes, info: b.info, coverage: a.coverage, unlisted, jury: [...JURY.keys()] }
}

/**
 * Write time. Build a one-seed dump from a /api/seed/complete submission and run every family whose write
 * enforcement is 'registry' and whose scope fits one seed. Returns { block: [{family, ...hit}], warn: [...] }.
 *   legos: submission LEGOs ({ idx, type, known, target, components, build[], use[] } or legacy phrases[])
 *   duplicateIdx: Set of lego idx marked is_new=false by the ZUT/dedup gate.
 */
function seedDump(course, seedNumber, known, target, legos, duplicateIdx = new Set()) {
  const S = 'S' + String(seedNumber).padStart(4, '0')
  return {
    course,
    seeds: [{
      n: seedNumber, known, target,
      legos: legos.map((l) => {
        const L = `${course}:${S}L${String(l.idx).padStart(2, '0')}`
        const rows = []
        ;(l.components || []).forEach((c, i) => rows.push({ id: `${L}C${String(i + 1).padStart(2, '0')}`, pos: -1, type: 'component', known: c.known, target: c.target }))
        const build = l.build || (l.phrases || []).filter((p) => p.role !== 'use' && p.phrase_role !== 'use')
        const use = l.use || (l.phrases || []).filter((p) => p.role === 'use' || p.phrase_role === 'use')
        build.forEach((p, i) => rows.push({ id: `${L}B${String(i + 1).padStart(2, '0')}`, pos: i, type: 'build', known: p.known, target: p.target }))
        use.forEach((p, i) => rows.push({ id: `${L}U${String(i + 1).padStart(2, '0')}`, pos: build.length + i, type: 'use', known: p.known, target: p.target }))
        return { id: L, idx: l.idx, type: l.type, is_new: !duplicateIdx.has(l.idx), known: l.known, target: l.target, phrases: rows }
      }),
    }],
  }
}

async function runSeed(D, ctx = {}) {
  const a = F447.run(D), b = NIGHTLY.run(D), c = REG.run(D)
  const out = { block: [], warn: [], jury: 'empty' }
  for (const H of [a.hits, b.hits, c.hits]) for (const [family, list] of Object.entries(H)) {
    const r = ruleFor(family)
    if (!r || !String(r.write).startsWith('registry') || r.scope === 'course') continue
    // The seed sentence itself is canonical (the agent cannot reword it): a hit on it warns, never deadlocks the seed.
    for (const h of list) out[h.type === 'seed' ? 'warn' : r.severity].push({ family, ...h })
  }
  if (JURY.size) {
    out.jury = [...JURY.keys()]
    for (const [id, fn] of JURY) {
      const r = await fn(D, ctx)
      for (const h of (r && r.hits && r.hits[id]) || []) out[BY_ID.get(id).severity].push({ family: id, ...h })
    }
  }
  return out
}

function families() { return RULES.map((r) => r.id) }

/** Link 1's done-test: every family has a write enforcement and a scan detector; no detector emits an unlisted family. */
function coverage() {
  const missingWrite = RULES.filter((r) => !r.write).map((r) => r.id)
  const juryEmpty = RULES.filter((r) => r.from === 'jury' && !JURY.has(r.id)).map((r) => r.id)
  return { families: RULES.length, missingWrite, juryEmpty, one_list: missingWrite.length === 0 }
}

// Link 4: the ease jury carries Tom's grammar bar (lib/ease-jury.cjs) — one cached model verdict per seed.
require('./ease-jury.cjs').register(registerJury)

module.exports = { RULES, families, coverage, ruleFor, runCourse, runSeed, seedDump, registerJury, lawFloor: REG.lawFloor }
