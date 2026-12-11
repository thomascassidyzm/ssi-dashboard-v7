'use strict'
/**
 * SEED STAGES — the course-production pipeline's per-seed runner (Popty-only plan d/45f826b6 §4 step 2; chain link 2).
 *
 *   translate  → the course seed's missing side, from the canonical English sentence (cached model call)
 *   decompose  → LEGOs + components + BUILD/USE phrases for the seed, as one /seed/complete body (cached model call)
 *   submit     → POST /api/seed/complete?replace=1 on course-builder (:3471) — upsert on Popty's deterministic ids,
 *                prune what the seed no longer holds. A 400 feeds its error list back to the model (max 2 retries);
 *                the retry prompt carries the errors, so it is its own cache key and replays identically.
 *
 * Every model call goes through services/shared/stage-cache.cjs, so building the same course twice makes no new
 * calls and submits the same bodies — the same rows (check: GET /api/course/:code/fingerprint).
 *
 * Writes go ONLY through Popty's routes (HTTP, with an editor identity); this module never touches the database.
 *
 * Hook slots, filled by later chain links and no-ops until then:
 *   hooks.profile(course)               → L1 profile / pair-contract text appended to the decompose prompt (link 3)
 *   hooks.jury(course, seed, body)      → { ok, errors[], seedFaults[] } before submit (link 4: lib/ease-jury.cjs);
 *                                         errors feed the decompose retry like a 400; seedFaults (the seed sentence
 *                                         itself is wrong) stop the seed as 'seed_fault' — only the stage that wrote
 *                                         the sentence can repair it (translateSeed opts.repair). Never a row patch.
 * Each hook's version string joins the cache key (hooks.version), so a new profile or jury is a new key.
 */
const stageCache = require('../../shared/stage-cache.cjs')
const { getLanguageName, getKnownLang } = require('./language-config.cjs')
const { phraseFloor } = require('./phrase-structure.cjs')

const STAGE_VERSION = { translate: 1, decompose: 1 }
const PROMPT_VERSION = { translate: 't1', decompose: 'd4' }
const API = process.env.COURSE_BUILDER_URL || 'http://localhost:3471/api'
const IDENTITY = { 'x-agent-id': 'course-pipeline', 'x-agent-role': 'checker', 'content-type': 'application/json' }
const MAX_RETRIES = 2

const langName = (code) => getLanguageName(`${code}_for_eng`)
const sides = (course) => {
  const [target] = course.split('_for_')
  const known = getKnownLang(course)
  return { target: target.split('_')[0], known, targetName: getLanguageName(course), knownName: langName(known) }
}

async function api(method, path, body) {
  const r = await fetch(API + path, { method, headers: IDENTITY, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let json; try { json = JSON.parse(text) } catch { json = { raw: text } }
  return { status: r.status, json }
}

/** First JSON object in a model answer (fenced or bare). */
function parseJson(text) {
  const m = String(text).match(/```(?:json)?\s*([\s\S]*?)```/)
  const s = m ? m[1] : String(text).slice(String(text).indexOf('{'), String(text).lastIndexOf('}') + 1)
  return JSON.parse(s)
}

// ── translate ───────────────────────────────────────────────────────────────────────────────────────────────
function translatePrompt(course, english, side, repair) {
  const s = sides(course)
  const lang = side === 'known' ? s.knownName : s.targetName
  return [
    `Translate this English sentence into ${lang} for a spoken-language course.`,
    'Rules: zero grammar errors; it may be a little formal or forced but must never be wrong; a native speaker must understand it.',
    'Informal "you" by default unless the sentence itself insists on formal. No parentheses, no notes, no alternatives.',
    `Answer with the ${lang} sentence only.`,
    '',
    english,
    ...(repair ? ['', `A grammar jury refused the earlier ${lang} sentence "${repair.previous}":`, ...repair.errors, 'Write a correct sentence that fixes every point.'] : []),
  ].join('\n')
}

/**
 * Canonical seeds and authored known-path originals carry a `{target}` placeholder ("I'm learning {target}",
 * "我在学{target}"). Fill it with the target language's name in the sentence's own language: English directly,
 * any other language through one cached call (the name and any grammar around it, e.g. an article).
 */
async function fillTarget(course, text, lang, opts = {}) {
  if (!text || !String(text).includes('{target}')) return text
  const s = sides(course)
  if (lang === 'eng') return String(text).split('{target}').join(s.targetName)
  const prompt = [
    `In this ${langName(lang)} sentence, replace {target} with the name of the ${s.targetName} language in ${langName(lang)},`,
    'adjusting only what grammar around it needs (article, case). Zero grammar errors. Answer with the sentence only.',
    '', text,
  ].join('\n')
  const { text: out } = await stageCache.cachedCall({
    stage: 'fill-target', stageVersion: 1, promptVersion: 'f1', model: opts.model || 'opus',
    input: { course, lang, text }, prompt, chatOpts: { timeout: 120000 },
  }, { chat: opts.chat })
  return out.trim().split('\n')[0].trim()
}

async function translateSeed(course, seed, english, opts = {}) {
  const { known, target } = sides(course)
  english = await fillTarget(course, english, 'eng', opts)
  if (opts.knownText) opts = { ...opts, knownText: await fillTarget(course, opts.knownText, known, opts) }
  const missing = []
  // opts.repair = { side, errors[] }: the ease jury refused this side of the seed — re-run the translate stage for it
  // with the faults in the prompt (a new cache key). Upstream repair; the row is never patched downstream.
  const repair = opts.repair && opts.repair.side
  if (!seed.known_text || repair === 'known') missing.push(['known', known])
  if (!seed.target_text || repair === 'target') missing.push(['target', target])
  const out = {}
  for (const [side, lang] of missing) {
    if (lang === 'eng') { out[`${side}_text`] = english; continue }
    // A seed authored in the known language (seed-sequence known path) keeps the learner's own sentence.
    if (side === 'known' && opts.knownText && repair !== 'known') { out.known_text = opts.knownText; continue }
    const fix = repair === side ? { previous: seed[`${side}_text`], errors: opts.repair.errors || [] } : null
    const prompt = translatePrompt(course, english, side, fix)
    const { text } = await stageCache.cachedCall({
      stage: 'translate', stageVersion: STAGE_VERSION.translate, promptVersion: PROMPT_VERSION.translate,
      model: opts.model || 'opus', input: { course, seed_number: seed.seed_number, side, english, ...(fix ? { repair: fix } : {}) }, prompt,
      chatOpts: { timeout: 180000 },
    }, { chat: opts.chat, refresh: opts.refresh })
    out[`${side}_text`] = text.trim().split('\n')[0].trim()
  }
  if (!Object.keys(out).length) return { changed: false, seed }
  if (opts.dryRun) return { changed: true, seed: { ...seed, ...out } }
  const r = await api('POST', `/course/${course}/translate`, { translations: [{ seed_number: seed.seed_number, ...out }] })
  if (r.status >= 300) throw new Error(`translate write failed for S${seed.seed_number}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`)
  return { changed: true, seed: { ...seed, ...out } }
}

// d2 (link 5, 2026-12-08): d1 asked every LEGO for 4 BUILD + 5 USE, so seed 1 (no inventory) padded with duplicates, unknown
// words and one-word-swap twins and was refused three times on both shadow courses. The count now reads the validator's own
// ramp (phrase-structure.cjs phraseFloor): seeds 1-3 write only the distinct phrases their tiny vocabulary allows, never
// fewer than the floor; seed 4 on keeps 4 BUILD + 5 USE (Tom's floor, 2026-06-16).
// d4: the prompt carries the opening LEGOs (promptInventory) and names the recombining-BUILD count the gate holds.
// d3: duplicates ignore punctuation (a BUILD "Can you" + USE "Can you?" refused zho S1 three times); the seed is the last LEGO's USE.
function phraseCountLine(seedNumber) {
  if (seedNumber > 3) return 'For EACH LEGO write at least 4 BUILD and at least 5 USE phrases ({known, target}):'
  const first = phraseFloor(seedNumber, 1), rest = phraseFloor(seedNumber, 2)
  return `Seed ${seedNumber} has almost no vocabulary yet: for EACH LEGO write only as many DISTINCT, correct BUILD and USE phrases ({known, target}) as the vocabulary genuinely allows, ` +
    `at least ${rest.minBuild} BUILD and ${rest.minUse} USE` + (first.minBuild !== rest.minBuild ? ` (LEGO 1 of seed 1 may have none)` : '') +
    ' — a short list of distinct phrases beats padding:'
}

// ── decompose ───────────────────────────────────────────────────────────────────────────────────────────────
function decomposePrompt(course, seed, inventory, extra, errors) {
  const s = sides(course)
  const inv = inventory.length
    ? inventory.map((l) => `${l.known_text} = ${l.target_text}`).join('\n')
    : '(none — this is the first seed)'
  return [
    `You are building seed ${seed.seed_number} of a ${s.targetName} course for ${s.knownName} speakers.`,
    `Seed: known "${seed.known_text}" → target "${seed.target_text}".`,
    '',
    'Break the target sentence into LEGOs (units the learner produces) that tile it exactly, in order.',
    '- type "A" = one meaningful word; type "M" = multi-word chunk and MUST carry components [{known, target}] that tile it.',
    '- At most 8 target syllables per LEGO. Grammatical particles are never their own LEGO: absorb them into an M chunk.',
    '- Same known → same target across the whole course (ZUT): reuse the inventory\'s mapping when the same meaning recurs.',
    '- known glosses name a producible intention, never a grammar label; no parentheses anywhere.',
    phraseCountLine(seed.seed_number),
    '- BUILD = the new LEGO plus already-introduced LEGOs; may be a fragment but must extend naturally into a full sentence.',
    `- The API counts it: for every LEGO except LEGO 1 of seed 1, at least ${seed.seed_number > 3 ? 2 : 1} BUILD phrase(s) must add a word from an EARLIER`,
    '  LEGO (an earlier LEGO of this seed, or the list below) to the new LEGO. A BUILD made only of the new LEGO\'s own words counts as none.',
    '- USE = complete sentences with zero grammar errors in BOTH languages; a little formal is fine, wrong is never fine.',
    '- Phrases use only this seed\'s LEGOs up to that one and the inventory below; whole chunks, never re-conjugated.',
    '- Every phrase contains its LEGO\'s exact target text.',
    '- The course API refuses: two phrases with the same target in one LEGO; USE twins that differ by one swapped word;',
    '  the LEGO (or one of its USE phrases) with a tacked-on ", tag"; the bare LEGO repeated as a phrase; any word not in the vocabulary.',
    '  Never build a phrase as a filler opener or tag joined by a comma to the LEGO or a USE phrase ("Sorry, I don\'t know",',
    '  "Excuse me, do you see me?", "I know, yes"): every word of a BUILD must be an earlier LEGO doing real work, no comma.',
    '  Duplicates ignore case and punctuation: a BUILD "can you" and a USE "Can you?" in one LEGO are the same phrase — write one.',
    '- The seed sentence itself is played as a USE of the LAST LEGO: put it there exactly as given, and nowhere else.',
    '',
    'Already-introduced LEGOs (known = target):',
    inv,
    extra ? `\n${extra}` : '',
    errors && errors.length ? `\nYour previous answer was refused by the course API with these errors — fix every one:\n${errors.join('\n')}` : '',
    '',
    'Answer with JSON only:',
    '{"legos":[{"idx":1,"type":"A","known":"…","target":"…","components":[],"build":[{"known":"…","target":"…"}],"use":[{"known":"…","target":"…"}]}]}',
  ].join('\n')
}

function errorsOf(json) {
  const out = []
  const walk = (v) => {
    if (v == null) return
    if (typeof v === 'string') { out.push(v); return }
    if (Array.isArray(v)) { v.forEach(walk); return }
    if (typeof v === 'object') {
      if (v.message || v.error) out.push([v.error, v.message, v.lego_id || v.lego, v.phrase || v.known].filter(Boolean).join(' — '))
      // The ROWS a gate refused, not just its count (link 5d, zho S5: "2 template-stamp row(s)" three times over —
      // a retry that cannot see which rows failed fixes one and breaks another).
      for (const r of v.rejects || []) out.push(`${v.lego_id || ''} refused BUILD row "${r.target}" (${r.class}${r.detail ? ' ' + r.detail : ''}) — ${v.hint || ''}`.trim())
      for (const p of v.failing_phrases || []) out.push(`${v.lego_id || ''} phrase "${p}" does not contain the LEGO target "${v.lego_target}" — ${v.hint || ''}`.trim())
      if (v.type === 'build_template' && !(v.rejects || []).length && v.hint) out.push(`${v.lego_id}: ${v.recombining}/${v.required} BUILD rows recombine earlier LEGOs — ${v.hint}`)
      // A phrase-level ZUT collision is not an error: the server HOLDS OUT the colliding rows and reports them under
      // warnings — then the basket fails its floor ("BUILD: need 3+, got 0") with no word about why (link 5e, ita S4
      // "puoi …": nine attempts refused on the floor). The retry must see which prompts collided and with what, so it
      // can CONSOLIDATE to the existing target or DIFFERENTIATE the known prompt; the gate itself is unchanged.
      if (v.type === 'zut_phrase') for (const c of v.collisions || []) out.push(`ZUT: known "${c.known}" already maps to "${c.existing_target}" (S${c.existing_seed}); your row gave "${c.new_target}", so it was held out and does not count toward the floor — reuse "${c.existing_target}" for that prompt or choose a different known prompt`)
      for (const k of ['errors', 'violations', 'details']) if (v[k]) walk(v[k])
      for (const w of v.warnings || []) if (w && w.type === 'zut_phrase') walk(w)
    }
  }
  walk(json)
  return [...new Set(out)].slice(0, 40)
}

/**
 * Earlier LEGOs that already cover a stretch of this seed, both sides (link 5e, ita S4 "Puoi ripetere, per favore?" after
 * S3 "Puoi ripetere?"): asked for 4 BUILD + 5 USE per LEGO, the model re-debuted the covered stretch as new LEGOs, whose
 * phrases collided under ZUT with S3's — nine refusals. A reused LEGO is not new (the write gate skips its phrases), so the
 * retry is told which ones to reuse. Retry feedback only: the attempt-0 prompt, and so every replay key, is unchanged.
 */
function reuseHints(seed, inventory) {
  const norm = (t) => ' ' + String(t || '').toLowerCase().replace(/[^\p{L}\p{M}'\s]+/gu, ' ').replace(/\s+/g, ' ').trim() + ' '
  const sk = norm(seed.known_text), st = norm(seed.target_text)
  const seen = new Set(), out = []
  for (const l of inventory) {
    const k = norm(l.known_text), t = norm(l.target_text)
    if (k.trim().split(' ').length < 2 && t.trim().split(' ').length < 2) continue
    if (!sk.includes(k) || !st.includes(t) || seen.has(k + '|' + t)) continue
    seen.add(k + '|' + t)
    out.push(`Reuse "${l.known_text}" = "${l.target_text}": an earlier seed already teaches it and it covers part of this seed. Make it one LEGO with exactly that known and target; a reused LEGO is not new and needs no BUILD or USE phrases. Write phrases only for the LEGOs that are new in this seed.`)
  }
  return out
}

/** Word tokens of a sentence; Han characters count one each. */
function tokens(text) {
  const out = new Set()
  for (const w of String(text || '').toLowerCase().split(/[^\p{L}\p{M}']+/u)) {
    if (!w) continue
    if (/\p{Script=Han}/u.test(w)) for (const ch of w) out.add(ch); else out.add(w)
  }
  return out
}

/**
 * The slice of the inventory this seed's prompt carries: the earlier LEGOs sharing a target word with the seed.
 * This is what keeps invalidation exact — a changed seed re-keys only the later seeds whose sentence actually
 * uses one of its LEGOs' words, never the whole tail of the course — and it keeps prompts short.
 */
function relevantInventory(seed, inventory) {
  const want = tokens(seed.target_text)
  const seen = new Set()
  return inventory.filter((l) => {
    const k = `${l.known_text}\u0000${l.target_text}`
    if (seen.has(k)) return false
    const hit = [...tokens(l.target_text)].some((t) => want.has(t))
    if (hit) seen.add(k)
    return hit
  })
}

/**
 * The course's opening LEGOs (the first OPENING_LEGOS in running order) — always in the prompt, beside the relevant
 * slice. d4 (link 5c): relevantInventory alone showed S2 "(none — this is the first seed)" when it shared no word with
 * S1, so no BUILD could combine its LEGOs with anything earlier and the anti-template gate (checkBuildRecombination:
 * 1 recombining BUILD per LEGO on S1-S3, 2 from S4) refused every LEGO. The opening LEGOs are the course's commonest
 * stock and change only when the foundation itself is rebuilt — which re-keys the course anyway — so invalidation
 * stays exact for every other change.
 */
const OPENING_LEGOS = 12
function promptInventory(seed, inventory) {
  const rel = new Set(relevantInventory(seed, inventory).map((l) => `${l.known_text}\u0000${l.target_text}`))
  const seen = new Set()
  return inventory.filter((l, i) => {
    const k = `${l.known_text}\u0000${l.target_text}`
    if (seen.has(k) || !(i < OPENING_LEGOS || rel.has(k))) return false
    seen.add(k)
    return true
  })
}

function decomposeSpec(course, seed, inventory, opts, extra, errors, attempt) {
  const hooks = opts.hooks || {}
  const inv = promptInventory(seed, inventory)
  return {
    stage: 'decompose', stageVersion: STAGE_VERSION.decompose, promptVersion: PROMPT_VERSION.decompose,
    model: opts.model || 'opus',
    input: { course, seed_number: seed.seed_number, known: seed.known_text, target: seed.target_text, attempt, hooks: hooks.version || null },
    prompt: decomposePrompt(course, seed, inv, extra, errors), chatOpts: { timeout: 600000 },
  }
}

/** The first-attempt cache key of a seed's decompose stage as things stand now — the stale check's measure. */
async function decomposeKey(course, seed, inventory, opts = {}) {
  const hooks = opts.hooks || {}
  const extra = hooks.profile ? await hooks.profile(course) : ''
  const spec = decomposeSpec(course, seed, inventory, opts, extra, [], 0)
  return stageCache.stageKey({ ...spec, model: stageCache.resolveModel(spec.model) })
}

/**
 * Build one seed end to end. Returns { seed_number, status, attempts, keys, hits, legos }.
 * `inventory` is the course's LEGOs from earlier seeds ({known_text, target_text}), in running order.
 */
async function buildSeed(course, seed, inventory, opts = {}) {
  const hooks = opts.hooks || {}
  const extra = hooks.profile ? await hooks.profile(course) : ''
  const keys = []
  let hits = 0
  let errors = []
  const seen = []
  // trail: one entry per decompose attempt — what refused it (json | jury | api) or ok — the measures' raw record.
  const trail = []
  // Replay (link 5e): a seed whose first answer was refused and built on a retry used to replay attempt 0 (a hit),
  // be refused again, and then miss on the retry — its key carries the API's error text, which need not repeat
  // byte for byte. The answer that was ACCEPTED is now recorded against the attempt-0 key (all the seed's inputs:
  // seed texts, prompt inventory, profile+jury versions, model), so an unchanged seed replays that answer directly.
  // It still passes the jury (cached on the same rows) and the write gate; any refusal falls back to the full loop,
  // and any changed input is a new attempt-0 key with no resolution — genuine invalidation is untouched.
  const spec0 = decomposeSpec(course, seed, inventory, opts, extra, [], 0)
  const key0 = stageCache.stageKey({ ...spec0, model: stageCache.resolveModel(spec0.model) })
  const resolved = opts.refresh ? null : stageCache.getResolution(key0)
  const submit = async (text, step, attempt) => {
    let body
    try { body = parseJson(text) } catch (e) { step.outcome = 'json'; return { errors: [`Answer was not valid JSON: ${e.message}`] } }
    body = { course_code: course, seed_number: seed.seed_number, known_text: seed.known_text, target_text: seed.target_text, legos: body.legos || [], replace: true }
    if (hooks.jury) {
      const verdict = await hooks.jury(course, seed, body)
      if (verdict && verdict.verdict) {
        step.jury = { hit: !!verdict.verdict.hit, faults: verdict.verdict.faults.map((f) => ({ id: f.id, kind: f.kind, family: f.family, side: f.side, why: f.why, known: f.known, target: f.target })) }
      }
      if (verdict && verdict.seedFaults && verdict.seedFaults.length) { step.outcome = 'seed_fault'; return { seedFaults: verdict.seedFaults } }
      if (verdict && !verdict.ok) { step.outcome = 'jury'; return { errors: verdict.errors && verdict.errors.length ? verdict.errors : ['jury refused'] } }
      // Passed. The write gate's jury slot is NOT asked again (body.jury stays off): the route normalises the rows and
      // appends the seed as a USE row, so its key would differ and it would make a second, slower call inside the request.
    }
    if (opts.dryRun) { step.outcome = 'ok'; return { done: 'dry-run', body } }
    const r = await api('POST', `/seed/complete?replace=1&attempt=${attempt}`, body)
    if (r.status < 300) { step.outcome = 'ok'; return { done: 'built', body } }
    let errs = errorsOf(r.json)
    if (!errs.length) errs = [`HTTP ${r.status}: ${JSON.stringify(r.json).slice(0, 400)}`]
    step.outcome = 'api'; step.status = r.status; step.errors = errs.slice(0, 20)
    return { errors: errs, fatal: r.status >= 500 }
  }
  if (resolved && typeof resolved.output === 'string') {
    const step = { attempt: 'replay', hit: true, from_attempt: resolved.attempt }
    trail.push(step)
    const out = await submit(resolved.output, step, resolved.attempt)
    if (out.done) return { seed_number: seed.seed_number, status: out.done, attempts: 1, keys: [key0], hits: 1, trail, replayed: true, legos: out.body.legos }
    // Refused now although nothing in the key changed (a gate or a state outside the key moved): rebuild properly.
  }
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    // --refresh re-asks EVERY attempt (link 5e: refreshing only attempt 0 replayed the same refused retries from cache).
    // Every earlier refusal rides along, not only the last: a retry told only the latest complaint fixes it and breaks
    // an earlier rule again (zho S5: comma-tag stamp → containment → a 'who' row the jury refused, 3 gates in 3 tries).
    if (errors.length) seen.push(...errors.filter((e) => e !== 'Validation failed').map((e) => `(try ${attempt}) ${e}`))
    if (errors.length && attempt === 1) seen.push(...reuseHints(seed, inventory))
    const res = await stageCache.cachedCall(decomposeSpec(course, seed, inventory, opts, extra, [...new Set(seen)].slice(-60), attempt),
      { chat: opts.chat, refresh: !!opts.refresh })
    keys.push(res.key); if (res.hit) hits++
    const step = { attempt, hit: !!res.hit }
    trail.push(step)
    const out = await submit(res.text, step, attempt)
    if (out.seedFaults) {
      // The seed sentence itself is wrong: a decompose retry cannot fix it. Hand it back to the stage that wrote it.
      return { seed_number: seed.seed_number, status: 'seed_fault', attempts: attempt + 1, keys, hits, trail, seedFaults: out.seedFaults,
        errors: out.seedFaults.map((f) => `${f.id} ${f.family} (${f.side}): ${f.why}`) }
    }
    if (out.done) {
      if (out.done === 'built' && keys[0] === key0) stageCache.putResolution(key0, { output: res.text, attempt, key: res.key })
      return { seed_number: seed.seed_number, status: out.done, attempts: attempt + 1, keys, hits, trail, legos: out.body.legos }
    }
    errors = out.errors
    if (out.fatal) break
  }
  return { seed_number: seed.seed_number, status: 'failed', errors, keys, hits, trail }
}

module.exports = { STAGE_VERSION, PROMPT_VERSION, api, errorsOf, reuseHints, translateSeed, buildSeed, decomposeKey, relevantInventory, promptInventory, tokens,
  decomposePrompt, translatePrompt, parseJson, sides, fillTarget }
