'use strict'
/**
 * CONTENT-ADDRESSED STAGE CACHE (Popty-only plan d/45f826b6 §4 step 2; chain link 2).
 *
 * Every model call a course-production stage makes is keyed by
 *     sha256( stage + stage version + prompt version + resolved model id + input + rendered prompt )
 * and its answer stored under that key. A rerun with the same key returns the stored answer and makes no call,
 * so the same course built twice gets the same model output and therefore the same rows. A key changes — and
 * the stage really runs again — only when something that reaches the model changed: the input, the prompt
 * template, the stage's code version, or the model a family alias now resolves to.
 *
 * The rendered prompt is in the key as well as the input, so a template edit that forgets to bump its version
 * still misses the cache instead of replaying an answer to a question nobody asks any more.
 *
 * Store: one JSON file per key under STAGE_CACHE_ROOT (default ~/ssi-evidence/ssi-dashboard-v7/stage-cache —
 * out of the repo tree, like all machine-generated evidence; tools/lib/evidence-path.cjs). No table: a file
 * per key is the whole need (read by key, write once), it costs no migration, and it is inspectable by eye.
 * Writes are atomic (tmp + rename). Concurrent callers asking for the same key share one in-flight call.
 */
const crypto = require('crypto')
const fs = require('fs')
const os = require('os')
const path = require('path')

const ROOT = process.env.POPTY_STAGE_CACHE
  || path.join(process.env.SSI_EVIDENCE_ROOT || path.join(os.homedir(), 'ssi-evidence', 'ssi-dashboard-v7'), 'stage-cache')

/** JSON with object keys sorted at every depth, so equal values always hash equal. */
function canonical(v) {
  if (v === undefined) return 'null'
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
  return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex')

function stageKey({ stage, stageVersion, promptVersion, model, input, prompt }) {
  if (!stage || stageVersion == null || promptVersion == null || !model) throw new Error('stageKey: stage, stageVersion, promptVersion and model are all required')
  return sha(canonical({ stage, stageVersion, promptVersion, model, input: input ?? null, promptSha: prompt == null ? null : sha(String(prompt)) }))
}

const fileFor = (key, root = ROOT) => path.join(root, 'calls', key.slice(0, 2), key + '.json')

function get(key, root = ROOT) {
  try { return JSON.parse(fs.readFileSync(fileFor(key, root), 'utf8')) } catch { return null }
}

function put(key, record, root = ROOT) {
  const f = fileFor(key, root)
  fs.mkdirSync(path.dirname(f), { recursive: true })
  const tmp = `${f}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(record, null, 1))
  fs.renameSync(tmp, f)
  return record
}

/** The model id a family alias answers as today, so a new model behind 'opus' is a new key. */
function resolveModel(model) {
  try { return require('./claude-cli.cjs').latestModelId(model) || model } catch { return model }
}

const inflight = new Map()
const stats = { hits: 0, misses: 0 }

/**
 * One cached model call.
 *   spec: { stage, stageVersion, promptVersion, model, input, prompt, chatOpts }
 *   chat: (prompt, opts) => Promise<string>  — defaults to claude-cli's claudeChat (never the SDK)
 * Returns { text, key, hit }. Only successful answers are stored; a failed call stores nothing, so a retry is a
 * real retry. `refresh: true` forces a real call and overwrites the stored answer (the "rebuild this seed"
 * button's lever — never used by a plain rebuild).
 */
async function cachedCall(spec, { chat, root = ROOT, refresh = false } = {}) {
  const model = resolveModel(spec.model)
  const key = stageKey({ ...spec, model })
  if (!refresh) {
    const got = get(key, root)
    if (got && typeof got.output === 'string') { stats.hits++; return { text: got.output, key, hit: true } }
  }
  if (inflight.has(key)) return inflight.get(key)
  const ask = chat || require('./claude-cli.cjs').claudeChat
  const p = (async () => {
    stats.misses++
    const t0 = Date.now()
    const text = await ask(spec.prompt, { model: spec.model, ...(spec.chatOpts || {}) })
    put(key, { key, stage: spec.stage, stageVersion: spec.stageVersion, promptVersion: spec.promptVersion, model,
      input: spec.input ?? null, promptSha: sha(String(spec.prompt)), output: text, ms: Date.now() - t0, at: new Date().toISOString() }, root)
    return { text, key, hit: false }
  })().finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

/**
 * A stage's ACCEPTED answer for a first-attempt key (link 5e): when a downstream gate refuses attempt 0 and a retry
 * passes, the retry's key depends on the gate's error text, so a replay could not reach it. The accepted answer is
 * stored against the attempt-0 key — whose inputs fully determine the work — and the caller re-validates it.
 */
const resolutionKey = (key) => sha('resolution:' + key)
function getResolution(key, root = ROOT) { return get(resolutionKey(key), root) }
function putResolution(key, rec, root = ROOT) { return put(resolutionKey(key), { kind: 'resolution', for: key, ...rec, at: new Date().toISOString() }, root) }

module.exports = { ROOT, resolutionKey, getResolution, putResolution, canonical, sha, stageKey, get, put, cachedCall, resolveModel, stats, fileFor }
