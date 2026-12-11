'use strict'
/**
 * L1 PROFILE — the stage before translate (Popty-only plan d/45f826b6 §4 step 3; chain link 3).
 *
 * Tom (2026-12-08 17:36Z/17:38Z): the ANCHOR is the KNOWN language. Learners think in their own language and want to
 * say those thoughts as fast as possible, so the profile is in two parts:
 *
 *   KNOWN profile  — one per known language, shared by every target taught from it (l1-profiles/known/{known}.json).
 *                    Written by the model acting as a TEACHER: the learner's pragmatic habits at level 0 (managing the
 *                    talk: "I don't know", "say again", "I'm learning"), level 1 (immediate desires) and level 2
 *                    (joining the group conversation) — the L1 forms they reach for constantly (好不好 / 是不是 /
 *                    不知道 for Chinese speakers) and the job each does — plus the known side as a controlled language
 *                    (free glue, negators, NPI, gloss rules), which is what the pair contract is rendered from.
 *   PAIR adjustment — lighter, one per course (l1-profiles/{course}.json): the target's pronunciation and understanding
 *                    hazards for this L1, the cliff weights, and the PRAGMATIC MAP — for each known habit, the target's
 *                    least-load way of doing the same job.
 *
 * Both are committed files versioned by the sha of their own content — no table, no migration. The pair file records
 * the known profile's version it was made against, so a new known profile re-versions every pair from it; the pair
 * version joins the decompose cache key (seed-stages hooks.version), re-keying exactly the seeds of that course.
 *
 * The pair contract docs/pair-contracts/{course}.contract.cjs is RENDERED (renderContract), never hand-written, in
 * schema A keys (freeGlue / npiTokens / negationWords), never schema B's Array `freeClass`: validation.cjs
 * loadPairContract lends any `*_for_{known}` contract carrying an Array freeClass to the other courses with that known
 * language, and a generated contract must govern only its own pair. Rendered warn-only (ratified: null).
 */
const fs = require('fs')
const path = require('path')
const stageCache = require('../../shared/stage-cache.cjs')
const { sides, parseJson } = require('./seed-stages.cjs')

const STAGE_VERSION = 2
const KNOWN_PROMPT_VERSION = 'k1'
const PAIR_PROMPT_VERSION = 'p2'
const PROFILE_DIR = path.join(__dirname, '..', 'l1-profiles')
const KNOWN_DIR = path.join(PROFILE_DIR, 'known')
const CONTRACT_DIR = path.join(__dirname, '..', '..', '..', 'docs', 'pair-contracts')

/** The cliffs the sequencer front-loads (syn-choice §3); the pair profile weights them. */
const CLIFFS = ['negation', 'yn_question', 'copula', 'past', 'existential', 'locative']
/** Tom's levels = the metagraph's speakability layers 0–2 (services/shared/metagraph/speakability/tags.json). */
const LEVELS = [
  { level: 0, name: 'Meta', job: 'managing the conversation itself: not knowing, not understanding, asking to repeat or slow down, saying you are learning, checking you were understood' },
  { level: 1, name: 'Basic needs', job: 'immediate desires and needs: wanting something, asking where something is, what is going on, what something costs, can I' },
  { level: 2, name: 'Contributing', job: 'contributing to the immediate group conversation and joining in: agreeing, reacting, adding a thought, tagging a remark, inviting a reply' },
]

const knownName = (known) => sides(`eng_for_${known}`).knownName
const TEACHER = (k) => `You are an expert language TEACHER: fluent in ${k} and in the languages its speakers learn, and expert in the SSi method — the learner hears a prompt in their own language and SAYS it in the target; nothing is ever explained, everything is learnt from examples; one thought in the learner's language always maps to one target form. You are thinking about how to teach someone who has ONLY ${k}.`

function knownPrompt(known) {
  const k = knownName(known)
  return [
    TEACHER(k),
    '',
    `Profile ${k} as the learner's FIRST language — what they think and want to say first, whatever target they learn.`,
    'Learners think in their own language and want to say those thoughts in the target as fast as possible.',
    '',
    `1. levels: for each of these three levels, the pragmatic HABITS a ${k} speaker uses constantly to do that job in ${k}:`,
    ...LEVELS.map((l) => `   level ${l.level} (${l.name}): ${l.job}`),
    '   Each habit: {"id": snake_case, "level": 0|1|2, "l1_forms": [the ' + k + ' words/tags/particles they actually say],',
    '    "job": one line on what it does in the conversation, "frequency": 1-5 (5 = said all the time),',
    `    "transfer_risk": one line on what goes wrong when a ${k} speaker carries this habit into another language}.`,
    '   6–12 habits per level. Include the tags, softeners, fillers and back-channels this language leans on.',
    `2. first_thoughts: for each level, 8–15 short things a ${k} speaker most wants to be able to say first, written in ${k}`,
    '   with an English gloss: [{"level":0|1|2,"l1":"…","en":"…"}].',
    `3. known_side: ${k} as the PROMPT language, a controlled language:`,
    `   {"script": "latin|han|kana|hangul|arabic|devanagari|other", "freeGlue": [${k} function words needing no teaching],`,
    `    "negationWords": [${k} negators], "npiTokens": [${k} words free only under negation],`,
    `    "glossRules": {name: one-line rule for glossing target chunks into ${k}}}.`,
    '',
    'Answer with one JSON object only: {"levels":[…habits…],"first_thoughts":[…],"known_side":{…}}',
  ].join('\n')
}

function pairPrompt(course, kp) {
  const s = sides(course)
  const habits = kp.habits.map((h) => `- ${h.id} (level ${h.level}): ${h.l1_forms.join(' / ')} — ${h.job}`)
  return [
    TEACHER(s.knownName),
    `This course teaches ${s.targetName} to ${s.knownName} speakers. Their ${s.knownName} profile is already written; give only the light`,
    `adjustment ${s.targetName} needs:`,
    '',
    `1. pragmatic_map: for each habit below, the ${s.targetName} way of doing the SAME JOB with the least cognitive load for a`,
    `   ${s.knownName} speaker — the form they can produce instead (not a literal translation when ${s.targetName} does the job differently).`,
    `   {"id": habit id, "target_forms": [${s.targetName} forms], "example_known": a ${s.knownName} line, "example_target": its ${s.targetName} line,`,
    '    "why": one line}. Every habit gets an entry.',
    ...habits,
    `2. understanding_hazards: ${s.targetName} constructions a ${s.knownName} speaker will misread, mis-map or fail to produce. 6–12 items.`,
    `3. pronunciation_hazards: ${s.targetName} sounds, clusters, stress or tone patterns a ${s.knownName} speaker finds hard to say. 6–12 items.`,
    '   Each hazard: {"id": snake_case, "label": short name, "weight": 1-5 (5 = a cliff that blocks production),',
    `    "cue": a lowercase regex (JavaScript source, no slashes) matching ${s.targetName} TEXT that shows it — simple and safe,`,
    `    "example": one short ${s.targetName} example, "why": one line}.`,
    `4. cliffs: for each of ${CLIFFS.join(', ')} give {"weight": 1-5, "cue": regex on ${s.targetName} text, "note": one line} — how hard for THIS L1.`,
    '',
    'Answer with one JSON object only: {"pragmatic_map":[…],"understanding_hazards":[…],"pronunciation_hazards":[…],"cliffs":{…}}',
  ].join('\n')
}

function safeRegex(src) {
  if (!src || typeof src !== 'string' || src.length > 200) return null
  try { new RegExp(src, 'iu'); return src } catch { return null }
}
const arr = (a) => (Array.isArray(a) ? a.map(String).filter(Boolean) : [])
const slug = (x) => String(x).toLowerCase().replace(/[^a-z0-9_]+/g, '_')
const clamp = (v, d) => Math.max(1, Math.min(5, Number(v) || d))

function cleanKnown(known, raw) {
  const habits = (Array.isArray(raw.levels) ? raw.levels : []).filter((h) => h && h.id && [0, 1, 2].includes(Number(h.level)))
    .map((h) => ({ id: slug(h.id), level: Number(h.level), l1_forms: arr(h.l1_forms), job: String(h.job || ''),
      frequency: clamp(h.frequency, 3), transfer_risk: h.transfer_risk || null }))
  const thoughts = (Array.isArray(raw.first_thoughts) ? raw.first_thoughts : [])
    .filter((t) => t && t.l1 && [0, 1, 2].includes(Number(t.level))).map((t) => ({ level: Number(t.level), l1: String(t.l1), en: String(t.en || '') }))
  const k = raw.known_side || {}
  return { known_lang: known, known_name: knownName(known), habits, first_thoughts: thoughts,
    known_side: { script: k.script || 'latin', freeGlue: arr(k.freeGlue), negationWords: arr(k.negationWords),
      npiTokens: arr(k.npiTokens), glossRules: k.glossRules && typeof k.glossRules === 'object' ? k.glossRules : {} } }
}

function cleanPair(course, raw, kp) {
  const hz = (list) => (Array.isArray(list) ? list : []).filter((h) => h && h.id).map((h) => ({
    id: slug(h.id), label: String(h.label || h.id), weight: clamp(h.weight, 1),
    cue: safeRegex(h.cue), example: h.example || null, why: h.why || null,
  }))
  const cliffs = {}
  for (const c of CLIFFS) {
    const v = (raw.cliffs || {})[c] || {}
    cliffs[c] = { weight: clamp(v.weight, 3), cue: safeRegex(v.cue), note: v.note || null }
  }
  const ids = new Set(kp.habits.map((h) => h.id))
  const pragmatic_map = (Array.isArray(raw.pragmatic_map) ? raw.pragmatic_map : []).filter((m) => m && ids.has(slug(m.id)))
    .map((m) => ({ id: slug(m.id), target_forms: arr(m.target_forms), example_known: m.example_known || null,
      example_target: m.example_target || null, why: m.why || null }))
  const s = sides(course)
  return { course_code: course, target_lang: s.target, known_lang: s.known, known_profile_version: kp.version,
    pragmatic_map, understanding_hazards: hz(raw.understanding_hazards), pronunciation_hazards: hz(raw.pronunciation_hazards), cliffs }
}

const baseCourse = (course) => String(course).replace(/_v\d+(?=_for_)|_v\d+$/, '')
const pairFile = (course) => path.join(PROFILE_DIR, `${baseCourse(course)}.json`)
const knownFile = (known) => path.join(KNOWN_DIR, `${known}.json`)
const readJson = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null)

function stamp(profile, meta) {
  const body = { ...profile }
  delete body.version; delete body.generated
  return { ...body, version: stageCache.sha(stageCache.canonical(body)).slice(0, 12), generated: meta }
}

const loadKnownProfile = (known) => readJson(knownFile(known))

/**
 * The profile a course reads: the pair adjustment merged with its known profile. Shape kept for every caller:
 * understanding_hazards, pronunciation_hazards, cliffs, known_side, version (the pair's), plus known + pragmatic_map.
 */
function loadProfile(course) {
  const pair = readJson(pairFile(course))
  if (!pair) return null
  const known = loadKnownProfile(pair.known_lang)
  if (!known) return null
  return { ...pair, known_side: known.known_side, known }
}

/** Known-language profile stage (cached). Writes l1-profiles/known/{known}.json. */
/** One cached call parsed as JSON; an unparseable answer gets ONE fresh attempt (its own cache key). */
async function cachedJson(spec, opts) {
  let last
  for (const attempt of [0, 1]) {
    const res = await stageCache.cachedCall(attempt ? { ...spec, input: { ...spec.input, attempt } } : spec,
      { chat: opts.chat, refresh: opts.refresh })
    try { return { res, json: parseJson(res.text) } } catch (e) { last = e }
  }
  throw last
}

const MIN_LEVEL_HABITS = 4
/** Levels a known profile under-covers — such a profile is regenerated, never used. */
const thinLevels = (kp) => LEVELS.filter((l) => kp.habits.filter((h) => h.level === l.level).length < MIN_LEVEL_HABITS)

/** Habits for ONE level, asked on their own — the whole-profile call regularly answers level 0 only. */
function levelPrompt(known, level, have) {
  const k = knownName(known)
  const L = LEVELS.find((l) => l.level === level)
  return [
    TEACHER(k), '',
    `Level ${level} (${L.name}): ${L.job}`,
    `List 6–12 pragmatic HABITS a ${k} speaker uses constantly to do THIS level's job in ${k}.`,
    have.length ? `Already listed (do not repeat): ${have.map((h) => h.id).join(', ')}` : '',
    `Each habit: {"id": snake_case, "level": ${level}, "l1_forms": [the ${k} words/tags/particles they actually say],`,
    '  "job": one line, "frequency": 1-5 (5 = said all the time),',
    `  "transfer_risk": one line on what goes wrong when a ${k} speaker carries this habit into another language}.`,
    'Answer with one JSON object only: {"levels":[…habits…]}',
  ].filter((l) => l !== '').join('\n')
}

async function generateKnownProfile(known, opts = {}) {
  const spec = { stage: 'l1-known-profile', stageVersion: STAGE_VERSION, promptVersion: KNOWN_PROMPT_VERSION,
    model: opts.model || 'opus', input: { known }, prompt: knownPrompt(known), chatOpts: { timeout: 900000 } }
  const { res, json } = await cachedJson(spec, opts)
  const base = cleanKnown(known, json)
  const keys = [res.key]
  for (const { level } of LEVELS) {
    const have = base.habits.filter((h) => h.level === level)
    if (have.length >= MIN_LEVEL_HABITS) continue
    const lv = await cachedJson({ stage: 'l1-known-level', stageVersion: STAGE_VERSION, promptVersion: KNOWN_PROMPT_VERSION,
      model: spec.model, input: { known, level, have: have.map((h) => h.id) }, prompt: levelPrompt(known, level, have),
      chatOpts: { timeout: 600000 } }, opts)
    const seen = new Set(base.habits.map((h) => h.id))
    for (const h of cleanKnown(known, lv.json).habits) if (!seen.has(h.id)) base.habits.push({ ...h, level })
    keys.push(lv.res.key)
  }
  base.habits.sort((a, b) => a.level - b.level)
  const kp = stamp(base, { stage_key: keys.join('+'), stage_version: STAGE_VERSION,
    prompt_version: KNOWN_PROMPT_VERSION, model: stageCache.resolveModel(spec.model) })
  const thin = thinLevels(kp)
  if (thin.length) throw new Error(`known profile ${known}: too few habits at level ${thin.map((l) => l.level).join(', ')}`)
  if (!opts.dryRun) { fs.mkdirSync(KNOWN_DIR, { recursive: true }); fs.writeFileSync(knownFile(known), JSON.stringify(kp, null, 2) + '\n') }
  return kp
}

/** Pair adjustment stage (cached), made against the committed known profile (generated first if absent). */
async function generateProfile(course, opts = {}) {
  const { known } = sides(course)
  const kp = loadKnownProfile(known) || await generateKnownProfile(known, opts)
  const spec = { stage: 'l1-pair-profile', stageVersion: STAGE_VERSION, promptVersion: PAIR_PROMPT_VERSION,
    model: opts.model || 'opus', input: { course, known_profile: kp.version }, prompt: pairPrompt(course, kp), chatOpts: { timeout: 900000 } }
  const res = await stageCache.cachedCall(spec, { chat: opts.chat, refresh: opts.refresh })
  const pair = stamp(cleanPair(baseCourse(course), parseJson(res.text), kp), { stage_key: res.key, stage_version: STAGE_VERSION,
    prompt_version: PAIR_PROMPT_VERSION, model: stageCache.resolveModel(spec.model) })
  if (!opts.dryRun) { fs.mkdirSync(PROFILE_DIR, { recursive: true }); fs.writeFileSync(pairFile(course), JSON.stringify(pair, null, 2) + '\n') }
  return { ...pair, known_side: kp.known_side, known: kp }
}

/** The pair contract source, schema A, generated from the merged profile. */
function renderContract(profile) {
  const k = profile.known_side
  const q = (v) => JSON.stringify(v)
  const negSrc = k.negationWords.length
    ? `/(^|[^\\p{L}])(${k.negationWords.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})([^\\p{L}]|$)/iu`
    : 'null'
  return [
    `// ${profile.course_code}.contract.cjs — GENERATED from services/course-builder/l1-profiles/${profile.course_code}.json`,
    `// (pair ${profile.version}, known ${profile.known.version}) by services/course-builder/lib/l1-profile.cjs renderContract.`,
    '// Do not hand-edit: change the profile and re-render (tools/course-pipeline/pipeline.cjs profile <course> --install-contract).',
    '// Schema A keys on purpose — an Array `freeClass` would make loadPairContract lend this file to other pairs.',
    '// ratified: null = advisory / warn-only until a human ratifies it.',
    '',
    'module.exports = {',
    `  course_code: ${q(profile.course_code)},`,
    `  known_lang: ${q(profile.known_lang)},`,
    '  ratified: null,',
    `  profile_version: ${q(profile.version)},`,
    `  known_profile_version: ${q(profile.known.version)},`,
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

/** The text the decompose prompt carries (seed-stages hooks.profile). */
function profileHookText(profile) {
  if (!profile) return ''
  const top = (list, n) => [...list].sort((a, b) => b.weight - a.weight).slice(0, n)
  const habit = Object.fromEntries(profile.known.habits.map((h) => [h.id, h]))
  return [
    `Learner profile (${profile.known_lang} speakers learning ${profile.target_lang}, pair ${profile.version}, known ${profile.known.version}):`,
    'Their own pragmatic habits and the target way of doing the same job — when a phrase can carry one, use the target way:',
    ...profile.pragmatic_map.filter((m) => habit[m.id] && habit[m.id].frequency >= 4).slice(0, 10)
      .map((m) => `- ${habit[m.id].l1_forms.join('/')} → ${m.target_forms.join(' / ')}`),
    'Understanding hazards — prefer phrases that recycle a hazard this seed already shows over ones that add a new one:',
    ...top(profile.understanding_hazards, 8).map((h) => `- ${h.label} (weight ${h.weight}): ${h.why || ''}`),
    'Pronunciation hazards — keep early phrases short where these cluster:',
    ...top(profile.pronunciation_hazards, 6).map((h) => `- ${h.label} (weight ${h.weight})`),
    ...spokenPromptRules(profile),
  ].join('\n')
}

/**
 * The known-side prompt rules the profile already holds, for languages whose profile says a yes/no question keeps
 * statement word order (link 5e, eng_v5_for_ita S3/S4: the generator never saw these rules, wrote practice row
 * "puoi ripetere piano" → "you can repeat slowly" beside the seeds' "Puoi …?" = "Can you …?", and every later
 * "can you …" row was held out by phrase ZUT). Prompts are SPOKEN: a '?' is not heard, so one such prompt must keep
 * one reading course-wide. Only emitted when the profile declares that question rule, so other courses' keys hold.
 */
function spokenPromptRules(profile) {
  const g = (profile.known_side && profile.known_side.glossRules) || {}
  if (!g.questions || !/declarative word order|intonation/i.test(g.questions)) return []
  return [
    `Known-side prompt rules (${profile.known_lang} profile):`,
    `- questions: ${g.questions}`,
    ...(g.pro_drop ? [`- pro_drop: ${g.pro_drop}`] : []),
    '- Prompts are spoken: the learner hears no question mark, so a yes/no question and the statement with the same words',
    '  are ONE prompt with ONE target. Where the seeds use such a prompt as a question, every phrase giving that prompt',
    '  gives the question target; never also write the statement reading of it. If a statement is genuinely needed, give it',
    '  different spoken words (an explicit subject allowed by the rules above, or other words), never the same prompt.',
  ]
}

/** seed-stages hooks for a course: { profile, version } from the committed profile (no-ops when absent). */
function hooksFor(course) {
  const p = loadProfile(course)
  if (!p) return {}
  const text = profileHookText(p)
  return { profile: async () => text, version: `profile:${p.version}` }
}

module.exports = { thinLevels, MIN_LEVEL_HABITS, STAGE_VERSION, KNOWN_PROMPT_VERSION, PAIR_PROMPT_VERSION, CLIFFS, LEVELS, PROFILE_DIR, KNOWN_DIR, TEACHER,
  knownPrompt, pairPrompt, generateKnownProfile, generateProfile, loadKnownProfile, loadProfile, renderContract, writeContract,
  profileHookText, spokenPromptRules, hooksFor, safeRegex, knownName }
