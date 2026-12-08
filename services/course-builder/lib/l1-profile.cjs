'use strict'
/**
 * L1 PROFILE — the stage before translate (Popty-only plan d/45f826b6 §4 step 3; chain link 3).
 *
 * One cached model call per pair writes what THIS learner's known language makes hard about THIS target:
 *   understanding_hazards  — target constructions the learner will misread or not parse (weight 1–5)
 *   pronunciation_hazards  — target sounds/patterns this L1 makes hard to SAY (weight 1–5)
 *   known_side             — the known language's free class, negation, NPI, gloss rules: the pair contract's input
 *
 * The profile is a committed file, services/course-builder/l1-profiles/{course}.json, versioned by the sha of its
 * own content — no table, no migration. Its version joins the decompose cache key (seed-stages hooks.version), so a
 * new profile re-keys every seed it touches and nothing else.
 *
 * The pair contract docs/pair-contracts/{course}.contract.cjs is RENDERED from the profile (renderContract), never
 * hand-written. It is rendered in schema A keys (freeGlue / npiTokens / negationWords), never schema B's Array
 * `freeClass`: validation.cjs loadPairContract lends any `*_for_{known}` contract carrying an Array freeClass to the
 * other courses with that known language, and a generated contract must govern only its own pair.
 * It is rendered warn-only (ratified: null) — ratification is a human act.
 */
const fs = require('fs')
const path = require('path')
const stageCache = require('../../shared/stage-cache.cjs')
const { sides, parseJson } = require('./seed-stages.cjs')

const STAGE_VERSION = 1
const PROMPT_VERSION = 'p1'
const PROFILE_DIR = path.join(__dirname, '..', 'l1-profiles')
const CONTRACT_DIR = path.join(__dirname, '..', '..', '..', 'docs', 'pair-contracts')

/** The cliffs the sequencer front-loads (syn-choice §3); the profile weights them for this pair. */
const CLIFFS = ['negation', 'yn_question', 'copula', 'past', 'existential', 'locative']

function profilePrompt(course) {
  const s = sides(course)
  return [
    `You are profiling a language pair for a spoken course that teaches ${s.targetName} to speakers of ${s.knownName}.`,
    `The learner hears a ${s.knownName} prompt and says the ${s.targetName} sentence. Nothing is ever explained; all is learnt from examples.`,
    '',
    `List the HAZARDS that ${s.knownName} as a first language creates for this learner:`,
    `1. understanding_hazards: ${s.targetName} constructions a ${s.knownName} speaker will misread, mis-map or fail to produce`,
    `   (structures ${s.knownName} lacks, false friends, word-order inversions, tense/aspect/article/agreement gaps). 8–16 items.`,
    `2. pronunciation_hazards: ${s.targetName} sounds, clusters, stress or tone patterns a ${s.knownName} speaker finds hard to say. 6–12 items.`,
    'Each hazard: {"id": snake_case, "label": short name, "weight": 1-5 (5 = a cliff that blocks production),',
    `  "cue": a lowercase regex (JavaScript source, no slashes) that matches ${s.targetName} TEXT showing the hazard — keep it simple and safe,`,
    `  "example": one short ${s.targetName} example, "why": one line on why ${s.knownName} makes it hard}.`,
    `3. cliffs: for each of ${CLIFFS.join(', ')} give {"weight": 1-5, "cue": regex on ${s.targetName} text, "note": one line} — how hard this cliff is for THIS L1.`,
    `4. known_side: the ${s.knownName} prompt language as a controlled language:`,
    `   {"script": "latin|han|other", "freeGlue": [${s.knownName} function words needing no teaching],`,
    `    "negationWords": [${s.knownName} negators], "npiTokens": [${s.knownName} words free only under negation],`,
    `    "glossRules": {name: one-line rule for glossing ${s.targetName} chunks into ${s.knownName}}}.`,
    '',
    'Answer with one JSON object only: {"understanding_hazards":[…],"pronunciation_hazards":[…],"cliffs":{…},"known_side":{…}}',
  ].join('\n')
}

function safeRegex(src) {
  if (!src || typeof src !== 'string' || src.length > 200) return null
  try { new RegExp(src, 'iu'); return src } catch { return null }
}

function clean(course, raw) {
  const hz = (list) => (Array.isArray(list) ? list : []).filter((h) => h && h.id).map((h) => ({
    id: String(h.id).toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
    label: String(h.label || h.id), weight: Math.max(1, Math.min(5, Number(h.weight) || 1)),
    cue: safeRegex(h.cue), example: h.example || null, why: h.why || null,
  }))
  const cliffs = {}
  for (const c of CLIFFS) {
    const v = (raw.cliffs || {})[c] || {}
    cliffs[c] = { weight: Math.max(1, Math.min(5, Number(v.weight) || 3)), cue: safeRegex(v.cue), note: v.note || null }
  }
  const k = raw.known_side || {}
  const arr = (a) => (Array.isArray(a) ? a.map(String).filter(Boolean) : [])
  const s = sides(course)
  return {
    course_code: course, target_lang: s.target, known_lang: s.known,
    understanding_hazards: hz(raw.understanding_hazards), pronunciation_hazards: hz(raw.pronunciation_hazards), cliffs,
    known_side: { script: k.script || 'latin', freeGlue: arr(k.freeGlue), negationWords: arr(k.negationWords),
      npiTokens: arr(k.npiTokens), glossRules: k.glossRules && typeof k.glossRules === 'object' ? k.glossRules : {} },
  }
}

const profileFile = (course) => path.join(PROFILE_DIR, `${course}.json`)

/** The committed profile, or null. `version` is the sha of the content without the version fields. */
function loadProfile(course) {
  const base = String(course).replace(/_v\d+$/, '')
  const f = profileFile(base)
  if (!fs.existsSync(f)) return null
  return JSON.parse(fs.readFileSync(f, 'utf8'))
}

function stamp(profile, meta) {
  const body = { ...profile }
  delete body.version; delete body.generated
  return { ...body, version: stageCache.sha(stageCache.canonical(body)).slice(0, 12), generated: meta }
}

/** Run the profile stage (cached) and write the committed file. Returns the stamped profile. */
async function generateProfile(course, opts = {}) {
  const spec = { stage: 'l1-profile', stageVersion: STAGE_VERSION, promptVersion: PROMPT_VERSION,
    model: opts.model || 'opus', input: { course }, prompt: profilePrompt(course), chatOpts: { timeout: 600000 } }
  const res = await stageCache.cachedCall(spec, { chat: opts.chat, refresh: opts.refresh })
  const profile = stamp(clean(course, parseJson(res.text)), { stage_key: res.key, stage_version: STAGE_VERSION,
    prompt_version: PROMPT_VERSION, model: stageCache.resolveModel(spec.model) })
  if (!opts.dryRun) {
    fs.mkdirSync(PROFILE_DIR, { recursive: true })
    fs.writeFileSync(profileFile(course), JSON.stringify(profile, null, 2) + '\n')
  }
  return profile
}

/** The pair contract source, schema A, generated from the profile. */
function renderContract(profile) {
  const k = profile.known_side
  const q = (v) => JSON.stringify(v)
  const negSrc = k.negationWords.length
    ? `/(^|[^\\p{L}])(${k.negationWords.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})([^\\p{L}]|$)/iu`
    : 'null'
  return [
    `// ${profile.course_code}.contract.cjs — GENERATED from services/course-builder/l1-profiles/${profile.course_code}.json`,
    `// (profile ${profile.version}) by services/course-builder/lib/l1-profile.cjs renderContract. Do not hand-edit:`,
    '// change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --write-contract).',
    '// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.',
    '// ratified: null = advisory / warn-only until a human ratifies it.',
    '',
    'module.exports = {',
    `  course_code: ${q(profile.course_code)},`,
    `  known_lang: ${q(profile.known_lang)},`,
    '  ratified: null,',
    `  profile_version: ${q(profile.version)},`,
    `  script: ${q(k.script)},`,
    `  freeGlue: ${q(k.freeGlue)},`,
    '  stemStrip: [],',
    `  npiTokens: ${q(k.npiTokens)},`,
    `  negationMarkers: ${negSrc},`,
    `  negationWords: ${q(k.negationWords)},`,
    '  glossSynonyms: {},',
    '  glossUnits: [],',
    '  constructions: [],',
    '  clusterRounds: {},',
    '  clusterSeeds: {},',
    `  glossRules: ${JSON.stringify(k.glossRules, null, 2).replace(/\n/g, '\n  ')},`,
    `  hazards: ${JSON.stringify({ understanding: profile.understanding_hazards.map((h) => [h.id, h.weight]),
      pronunciation: profile.pronunciation_hazards.map((h) => [h.id, h.weight]) })},`,
    '};',
    '',
  ].join('\n')
}

function writeContract(profile) {
  const f = path.join(CONTRACT_DIR, `${profile.course_code}.contract.cjs`)
  fs.writeFileSync(f, renderContract(profile))
  return f
}

/** The text the decompose prompt carries (seed-stages hooks.profile): the hazards a seed's phrases should respect. */
function profileHookText(profile) {
  if (!profile) return ''
  const top = (list, n) => [...list].sort((a, b) => b.weight - a.weight).slice(0, n)
  return [
    `Learner profile (${profile.known_lang} speakers learning ${profile.target_lang}, profile ${profile.version}):`,
    'Understanding hazards — prefer phrases that recycle a hazard this seed already shows over ones that add a new one:',
    ...top(profile.understanding_hazards, 8).map((h) => `- ${h.label} (weight ${h.weight}): ${h.why || ''}`),
    'Pronunciation hazards — keep early phrases short where these cluster:',
    ...top(profile.pronunciation_hazards, 6).map((h) => `- ${h.label} (weight ${h.weight})`),
  ].join('\n')
}

/** seed-stages hooks for a course: { profile, version } from the committed profile (no-ops when absent). */
function hooksFor(course) {
  const p = loadProfile(course)
  if (!p) return {}
  const text = profileHookText(p)
  return { profile: async () => text, version: `profile:${p.version}` }
}

module.exports = { STAGE_VERSION, PROMPT_VERSION, CLIFFS, PROFILE_DIR, profilePrompt, generateProfile, loadProfile,
  renderContract, writeContract, profileHookText, hooksFor, safeRegex }
