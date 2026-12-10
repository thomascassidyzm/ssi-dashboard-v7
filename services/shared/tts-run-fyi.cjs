/**
 * ONE LINE TO TOM WHEN A SINGLE TTS RUN PASSES ~£20 (Tom 2026-12-09, job #102). This replaces the re-record grant
 * ("lose the notion of a grant - we need to be more flexible here"): fills and re-records run for anyone working on the
 * course, and Tom hears once, after the fact, when one run gets expensive. It NEVER blocks: charge() is synchronous,
 * never throws, and the notice is fire-and-forget (a failed delivery is logged and dropped).
 *
 * THE ACCOUNTING is the door's own: every provider attempt renderWithRetry sends (and the spend guard bills) is
 * charged here with its characters, so a retry counts like the first try, as it is billed. A RUN is the job hold the
 * attempt runs under (a /render-batch), else the door's job label (a phase8 pass, a named job). An attempt with
 * neither is a lone clip and is not tallied — a single clip cannot reach £20.
 *
 * PRICE is an estimate in GBP per million characters, from rates this repo already records, converted at ~0.79 GBP/USD:
 * Azure S0 $4/M (audio-generation-planner.cjs); xAI $15/M (phase8 POD_CHARS_TO_COST); ElevenLabs overage $0.15/1k
 * (growth plan). CARTESIA is the estate's own billed figure, not a list price: job #382 (2026-09-26) paid Cartesia
 * 7.6M characters for "300 USD in one day" (Tom's words, quoted at the door in tts-service.cjs; ops/intentions.json
 * "burned the Cartesia Scale plan, about 300 USD") = ~$39.5/M. No per-character Cartesia rate is configured anywhere
 * else (voicelab/lab.cjs leaves it null for that reason). A provider with no recorded rate (google) is charged at the
 * Cartesia figure, the highest-volume billed rate we hold. Override any rate with TTS_FYI_GBP_PER_M_<PROVIDER>.
 */
const USD_GBP = 0.79
const CARTESIA_USD_PER_M = 300 / 7.6   // job #382's bill ÷ its characters
const GBP_PER_MILLION = {
  azure: 4 * USD_GBP, xai: 15 * USD_GBP, elevenlabs: 150 * USD_GBP, cartesia: CARTESIA_USD_PER_M * USD_GBP,
}
const DEFAULT_GBP_PER_MILLION = CARTESIA_USD_PER_M * USD_GBP
const THRESHOLD_GBP = 20
const MAX_RUNS = 500           // keep the tally bounded; the oldest runs fall out

const runs = new Map()         // key -> { gbp, chars, course, providers:Set, told }

function rate(provider, env = process.env) {
  const o = Number(env[`TTS_FYI_GBP_PER_M_${String(provider || '').toUpperCase()}`])
  if (o > 0) return o
  return GBP_PER_MILLION[String(provider || '').toLowerCase()] ?? DEFAULT_GBP_PER_MILLION
}

function runKey({ holdId, job }) {
  if (holdId != null) return `hold:${holdId}`
  if (job) return `job:${job}`
  return null
}

/** The line Tom gets. Pure. */
function fyiLine(key, r) {
  return `FYI: one TTS run (${key.replace(/^(hold|job):/, '')}${r.course ? `, ${r.course}` : ''}) has passed ~£${THRESHOLD_GBP} — about £${r.gbp.toFixed(0)} so far, ${r.chars.toLocaleString('en-GB')} chars via ${[...r.providers].join('/')}. Not stopped.`
}

/**
 * Charge one provider attempt. Returns the line it sent, or null. Never throws; never awaits the notice.
 * opts.notify(text) → Promise, injectable for tests.
 */
function charge({ holdId = null, job = null, course = null, provider, chars }, { notify = defaultNotify, env = process.env } = {}) {
  try {
    const key = runKey({ holdId, job })
    const n = Number(chars) || 0
    if (!key || !(n > 0)) return null
    let r = runs.get(key)
    if (!r) {
      r = { gbp: 0, chars: 0, course, providers: new Set(), told: false }
      runs.set(key, r)
      if (runs.size > MAX_RUNS) runs.delete(runs.keys().next().value)
    }
    r.gbp += (n / 1e6) * rate(provider, env)
    r.chars += n
    if (provider) r.providers.add(provider)
    if (r.told || r.gbp < THRESHOLD_GBP) return null
    r.told = true    // once per run, set BEFORE sending so a slow or failed delivery never doubles it
    const line = fyiLine(key, r)
    Promise.resolve().then(() => notify(line)).catch(e => console.warn(`[tts-run-fyi] FYI not delivered (run not affected): ${e && e.message}`))
    return line
  } catch (e) {
    console.warn(`[tts-run-fyi] tally failed (run not affected): ${e && e.message}`)
    return null
  }
}

/** Tom's Watson room, through the spend guard's existing fail-soft route (cron identity, /api/surface-notice). */
async function defaultNotify(text) {
  if (process.env.VITEST || process.env.TTS_SPEND_ALERTS === '0') return
  const surface = process.env.CS_SURFACE || 'http://localhost:4317'
  await require('./tts-spend-guard.cjs').tellWatson(surface, text)
}

function _reset() { runs.clear() }

module.exports = { charge, fyiLine, rate, runKey, THRESHOLD_GBP, GBP_PER_MILLION, _reset }
