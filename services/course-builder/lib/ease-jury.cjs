'use strict'
/**
 * EASE JURY — Tom's grammar bar as a model judge (Popty-only plan d/45f826b6 §4 step 5; chain link 4).
 *
 * The bar (Tom 2026-12-08): zero grammar errors in the known AND the target language; formal or forced is fine,
 * wrong never is; the jury judges "understood", not "native". It fills the two jury slots of the rule registry
 * (jury_grammar, jury_understood) and is the `hooks.jury(course, seed, body)` of the seed stage runner.
 *
 * One judgement per seed: every learner-facing row of the submission (the seed, each LEGO, every BUILD and USE)
 * goes to ONE cached model call (services/shared/stage-cache.cjs, Claude CLI only). Same rows + same jury version
 * → same key → no new call, so the stage hook and the write gate share one verdict.
 * Component rows are left out: their known side is a literal tiling gloss, exempt by Tom's ruling (2026-07-04),
 * and their target side is already held by the membership check.
 *
 * Repair goes UPSTREAM only. A fault is returned to the stage that made the row:
 *   LEGO/BUILD/USE rows → the decompose stage re-runs with the faults in its prompt (a new cache key);
 *   the seed row        → the translate stage re-runs for the side it wrote (pipeline.cjs build), or, when the
 *                         side is canonical English or the authored known-path original, the build stops and names it.
 * Nothing here edits a row.
 */
const stageCache = require('../../shared/stage-cache.cjs')
const { getLanguageName, getKnownLang } = require('./language-config.cjs')

const JURY_VERSION = 1
const PROMPT_VERSION = 'j1'
const VERSION = `ease-jury:${JURY_VERSION}${PROMPT_VERSION}`
const FAMILY = { grammar: 'jury_grammar', understood: 'jury_understood' }

function names(course) {
  const known = getKnownLang(course)
  return { targetName: getLanguageName(course), knownName: getLanguageName(`${known}_for_eng`) }
}

/** The rows the jury reads, from a one-seed dump (rule-registry seedDump). Components are left out (see header). */
function rowsOf(D) {
  const s = D.seeds[0]
  const rows = [{ id: 'S' + String(s.n).padStart(4, '0'), kind: 'seed', known: s.known, target: s.target }]
  for (const l of s.legos) {
    rows.push({ id: l.id.split(':').pop(), kind: 'lego', known: l.known, target: l.target })
    for (const p of l.phrases) if (p.type === 'build' || p.type === 'use') rows.push({ id: p.id.split(':').pop(), kind: p.type, known: p.known, target: p.target })
  }
  return rows
}

function juryPrompt(course, rows) {
  const { targetName, knownName } = names(course)
  return [
    `You are the grammar jury for a spoken ${targetName} course taught to ${knownName} speakers.`,
    `Each row below has a KNOWN side (${knownName}, what the learner means) and a TARGET side (${targetName}, what they say).`,
    '',
    'The bar — apply it exactly:',
    `- Zero grammar errors on BOTH sides. A row with any grammar error in ${knownName} or in ${targetName} fails "grammar".`,
    '- Formal, stiff, forced or textbook phrasing is FINE. Do not flag naturalness, style, register or word choice.',
    '  Only flag what is WRONG: agreement, conjugation, case, word order a native would call an error, a missing or',
    '  extra word that breaks the grammar, a wrong particle or article, broken spelling.',
    '- Judge "understood", not "native": a row fails "understood" only if a native speaker could not tell what it',
    '  means, or the two sides do not mean the same thing.',
    '- kind "lego" and kind "build" rows may be fragments. Judge a fragment as a fragment: it fails only if it is',
    '  wrong as far as it goes (it could not begin or sit inside any correct sentence). kind "use" and "seed" rows',
    '  are complete sentences and must be correct sentences.',
    '- When unsure whether something is an error, it is not. Flag only what you are sure is wrong.',
    '',
    'Rows (JSON):',
    JSON.stringify(rows.map((r) => ({ id: r.id, kind: r.kind, known: r.known, target: r.target }))),
    '',
    'Answer with JSON only, listing ONLY the rows that fail (an empty list when every row passes):',
    '{"faults":[{"id":"…","family":"grammar"|"understood","side":"known"|"target"|"both","why":"one short sentence naming the error and the correct form"}]}',
  ].join('\n')
}

function parseFaults(text) {
  const t = String(text)
  const m = t.match(/```(?:json)?\s*([\s\S]*?)```/)
  const s = m ? m[1] : t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)
  const j = JSON.parse(s)
  if (!j || !Array.isArray(j.faults)) throw new Error('jury answer has no faults[]')
  return j.faults
}

const inflight = new Map()
/**
 * Judge one seed. D = one-seed dump. Returns { version, key, hit, faults: [{id, kind, family, side, why, known, target}] }.
 * An unparseable answer is retried once under its own key (attempt 1); a second failure throws — never a silent pass.
 */
async function judge(D, opts = {}) {
  const course = D.course
  const rows = rowsOf(D)
  const byId = new Map(rows.map((r) => [r.id, r]))
  const memo = stageCache.sha(JSON.stringify([course, rows, opts.model || 'opus']))
  if (inflight.has(memo)) return inflight.get(memo)
  const run = (async () => {
    let lastErr
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await stageCache.cachedCall({
        stage: 'jury', stageVersion: JURY_VERSION, promptVersion: PROMPT_VERSION, model: opts.model || 'opus',
        input: { course, seed_number: D.seeds[0].n, rows, attempt }, prompt: juryPrompt(course, rows) + (attempt ? '\n(Answer with valid JSON only.)' : ''),
        chatOpts: { timeout: 300000 },
      }, { chat: opts.chat, refresh: opts.refresh && attempt === 0 })
      let faults
      try { faults = parseFaults(res.text) } catch (e) { lastErr = e; continue }
      faults = faults.filter((f) => byId.has(f.id) && FAMILY[f.family]).map((f) => ({ ...f, kind: byId.get(f.id).kind, known: byId.get(f.id).known, target: byId.get(f.id).target }))
      return { version: VERSION, key: res.key, hit: res.hit, faults }
    }
    throw new Error(`ease-jury: no parseable verdict for ${course} S${D.seeds[0].n}: ${lastErr && lastErr.message}`)
  })()
  inflight.set(memo, run)
  try { return await run } finally { inflight.delete(memo) }
}

function line(f) {
  return `${f.id} ${FAMILY[f.family]} (${f.side} side): known "${f.known}" / target "${f.target}" — ${f.why}`
}

/**
 * Registry slot function. Runs at write time only when the submission asks for it (ctx.jury, set by
 * POST /api/seed/complete body `jury: true` — the course pipeline sends it); other callers are unchanged.
 */
function registryFn(family) {
  return async (D, ctx = {}) => {
    if (!ctx.jury) return { hits: {} }
    const v = await judge(D, ctx)
    return { hits: { [family]: v.faults.filter((f) => FAMILY[f.family] === family).map((f) => ({ id: f.id, type: f.kind, side: f.side, why: f.why, known: f.known, target: f.target })) } }
  }
}

function register(registerJury) {
  registerJury('jury_grammar', registryFn('jury_grammar'))
  registerJury('jury_understood', registryFn('jury_understood'))
}

/**
 * The seed stage runner's hook: hooks.jury(course, seed, body) → { ok, errors[], seedFaults[], verdict }.
 * errors = faults in rows the decompose stage wrote (fed back to it as a retry, like a 400);
 * seedFaults = faults in the seed sentence itself, which only the stage that wrote the sentence can repair.
 */
function hook(opts = {}) {
  const { seedDump } = require('./rule-registry.cjs')
  return async (course, seed, body) => {
    const D = seedDump(course, seed.seed_number, seed.known_text, seed.target_text, body.legos || [])
    const v = await judge(D, opts)
    const seedFaults = v.faults.filter((f) => f.kind === 'seed')
    const rowFaults = v.faults.filter((f) => f.kind !== 'seed')
    return { ok: !v.faults.length, errors: rowFaults.map(line), seedFaults, verdict: v }
  }
}

/** Add the jury to a stage hook set; its version joins the decompose cache key, so a new jury re-runs decompose. */
function withJury(hooks = {}, opts = {}) {
  return { ...hooks, jury: hook(opts), version: [hooks.version, VERSION].filter(Boolean).join('|') }
}

module.exports = { VERSION, JURY_VERSION, PROMPT_VERSION, FAMILY, rowsOf, juryPrompt, parseFaults, judge, line, register, hook, withJury }
