/**
 * THE SPEND GUARD — the money check at every paid TTS provider call.
 *
 * Specimen (job #425, post-mortem of #382): between 2026-09-25 22:33Z and
 * 2026-09-26 20:47Z one fill driver posted phase8 /generate 37 times for
 * eng_for_hin. Pass 1 rendered the course's 19,023 missing clips; passes 2-37
 * rendered 246,934 more and not ONE of them was a new line — the linker could
 * not see the clips it had just made (a PostgREST read truncated at 60,000
 * rows), so every pass paid for them again. 7,631,695 Cartesia characters,
 * 95% of the 8M monthly pool, for 610,839 characters of new audio. Every pass
 * reported "status: completed, failed: 0". Nothing watched money.
 *
 * #383 fixed that cause and put a per-pass cap in phase8 (runSpendCap). This
 * module is the layer that does NOT trust any caller to be right about what is
 * missing. It sits at the provider call itself — the guarded doors listed in
 * tools/check-tts-door.cjs GUARDED_DOORS — and, before EVERY attempt (a retry
 * or a re-roll is billed like the first):
 *
 *   1. RESERVE   one atomic call to the SHARED ledger (Supabase,
 *                ops/sql/20260927-tts-spend-ledger.sql tts_spend_reserve):
 *                under a per-provider advisory lock it checks the provider's
 *                trip, its spend today against the daily cap, its spend this
 *                billing cycle against the stop share of the monthly pool, and
 *                how often these same words + voice + provider were sent in the
 *                repeat window — and inserts the reservation in the SAME
 *                transaction. Every host and every worker queues on one lock,
 *                so none of them can overshoot a cap (job #430; #425's
 *                host-local check-then-append could, on both counts).
 *   2. MIRROR    a local JSONL, written AHEAD of the reservation (intent) and
 *                after it (call / refused). It is a record for the host, never
 *                the authority: nothing reads it to decide.
 *   3. LIMITS    the committed baseline (DEFAULT_BUDGETS, in this file) holds
 *                unless ops/tts-spend-budgets.json lowers it — or raises it
 *                with a signed, dated, expiring raise (by / why / until, at most
 *                RAISE_MAX_DAYS out). An unsigned raise is ignored and logged;
 *                an override file from TTS_SPEND_BUDGETS is ignored unless it is
 *                signed. Every change in the limits in force is logged here and
 *                logged in the DB (tts_spend_limit_log) with the host.
 *   4. PROVIDER  where the provider reports its own usage (ElevenLabs
 *                /v1/user/subscription; Cartesia /usage/credits with an ADMIN
 *                key), compares it with the ledger; if the provider has billed
 *                materially more, something spends outside the door: the
 *                provider is tripped on every host. If a configured reader
 *                CANNOT be read, the guard fails closed past a small allowance
 *                (tiny calls pass, runs stop) and says so.
 *   5. ALERT     any refusal, any first crossing of a daily alert line or of
 *                50% / 80% of a pool, any limits change, is logged loudly
 *                and appended to an alerts file beside the mirror. Tom gets a
 *                needs-you card only for money beyond a prepaid plan or usage
 *                past the limit in force (raiseNeedsTom, LIMIT_PASSED).
 *
 * A refusal throws TtsSpendGuardError, whose message carries "(402)" so the
 * door's retry classifier treats it as a non-retriable client error — a
 * refused call is never re-rolled.
 *
 * Fail CLOSED throughout: an unreachable ledger DB, an unreadable budget file,
 * an unwritable mirror, a malformed answer from the DB — each refuses the
 * render. A render the guard cannot account for is a render it cannot bound.
 */

const fs = require('fs')
const os = require('os')
const path = require('path')
const crypto = require('crypto')
const { ticketProblem } = require('./door-ticket.cjs')
const chain = require('./chain-context.cjs')

// ─── Configuration ──────────────────────────────────────────────────────────

/**
 * THE COMMITTED BASELINE. Characters, not dollars (Kai reads TTS in characters
 * against the pool). cycleStartDay: the day of the month the pool resets (UTC)
 * — for Cartesia NOT KNOWN to this repo (job #430 gap); 1 until someone reads
 * it off the Cartesia dashboard. The budget file may LOWER any of these freely;
 * anything looser needs a signed raise.
 */
const DEFAULT_BUDGETS = Object.freeze({
  // Cartesia (Tom 2026-10-07, r-2026-10-07-tts-daily-cap-is-a-runaway): renews on the 23rd; the 8M pool is an ALLOWANCE, not a stop —
  // overage ($38/M chars) is fine, so there is no cycle stop; passing 8M sends one notice to Watson (overageAllowed).
  cartesia:   Object.freeze({ monthlyPoolChars: 8_000_000, cycleStartDay: 23, dailyCapChars: 1_000_000, alertDailyChars: 300_000, stopAtShareOfPool: 0.5, overageAllowed: true }),
  elevenlabs: Object.freeze({ monthlyPoolChars:   351_350, cycleStartDay: 1, dailyCapChars:   200_000, alertDailyChars:  50_000, stopAtShareOfPool: 0.95 }),
  xai:        Object.freeze({ monthlyPoolChars: 5_000_000, cycleStartDay: 1, dailyCapChars:   500_000, alertDailyChars: 150_000, stopAtShareOfPool: 0.5 }),
  azure:      Object.freeze({ monthlyPoolChars: 5_000_000, cycleStartDay: 1, dailyCapChars:   500_000, alertDailyChars: 150_000, stopAtShareOfPool: 0.5 }),
  google:     Object.freeze({ monthlyPoolChars: 1_000_000, cycleStartDay: 1, dailyCapChars:   100_000, alertDailyChars:  30_000, stopAtShareOfPool: 0.5 }),
  // ABAIR: a free daily allowance (ALLOWANCE_PROVIDERS below), so no meaningful monthly pool — the stop is the daily fair-use cap.
  abair:      Object.freeze({ monthlyPoolChars: 1_000_000, cycleStartDay: 1, dailyCapChars:    12_500, alertDailyChars:  10_000, stopAtShareOfPool: 1 }),
})
/**
 * FREE-ALLOWANCE PROVIDERS (job #525, Kai's room 2026-11-09: "ABAIR is free … re-route ABAIR-lane alerts to Kai's room, not
 * Tom's, and label them as allowance, not spend; keep a cap as a fair-use guard"). Nothing is billed: the provider gives a
 * daily token allowance under fair-use terms. So the guard still counts and caps it — that cap is the FAIR-USE guard — but
 * every alert says "allowance", never "spend", and goes to the owner's room (toPerson), never to Tom's needs-you board.
 *   ABAIR (Trinity Irish TTS, trial lane only): 8 tokens per character. The key's own /v4/apikey/status reported a
 *   daily_cap of 100,000 tokens on 2026-11-09 = 12,500 characters, so the guard stops there (ABAIR would refuse past it
 *   anyway); the room's figure is 0.5M tokens/day — if the key is upgraded to that, raise dailyCapChars to 62,500.
 */
const ALLOWANCE_PROVIDERS = Object.freeze({
  abair: Object.freeze({ owner: 'kai', label: 'ABAIR', tokensPerChar: 8, relay: 'abair-allowance' }),
})
const isAllowanceProvider = (provider) => Object.prototype.hasOwnProperty.call(ALLOWANCE_PROVIDERS, String(provider || ''))

/** Any provider not named above (a bake-off candidate, a new vendor): the tightest. */
const UNKNOWN_PROVIDER_BUDGET = Object.freeze({ monthlyPoolChars: 200_000, cycleStartDay: 1, dailyCapChars: 20_000, alertDailyChars: 5_000, stopAtShareOfPool: 0.5 })
// maxPerKey 3 (job #677, was 6): one slot's veracity re-rolls (audio-veracity
// renderChecked, 3 attempts). Tonight's specimen: #626·I's "ha detto qualcos'altro?"
// was quarantined 3× on its LEGO slot, then re-rolled 3× more on a phrase slot with
// the same words, because a rejected take never reaches the library. After three
// takes of the same words in one voice, a fourth needs a human to listen first.
// maxPerKey 5 (job #590, Tom 2026-10-13, ruling "TTS spend guard repeat limit 5 per
// 24h"): 3 stopped legitimate re-voice runs; a sixth identical send is still a loop.
const DEFAULT_REPEAT = Object.freeze({ maxPerKey: 5, windowHours: 24 })
/** Pool shares at which a human is told, whatever the stop share is. */
const POOL_ALERT_SHARES = [0.5, 0.8]
/** cycleCapChars for a provider whose allowance may be overrun (overageAllowed): no cycle stop. */
const NO_CYCLE_STOP_CHARS = 1e12
const POOL_OVERAGE = 'POOL_OVERAGE'
/**
 * Provider-vs-ledger: trip when the provider's delta exceeds ours by this factor
 * AND this many chars. unverifiedAllowanceChars: what one process may reserve
 * while a CONFIGURED usage reader cannot be read — tiny calls pass, runs stop.
 */
/**
 * A provider with no usage reader is a KNOWN LIMIT, never a decision: said ONCE
 * per host (the alerts log remembers it across processes and days), never
 * re-raised daily (job #515 for Cartesia, #521 for Azure and every other).
 * Each entry names what would switch the provider check on; a provider not
 * listed gets NO_READER_LIMIT. Cartesia's /usage/credits answers only an admin
 * key (401 on the normal key: job #440, re-checked job #515).
 */
const KNOWN_USAGE_LIMITS = Object.freeze({
  azure: 'Azure Speech has no usage reader here: the AZURE_SPEECH_KEY can synthesise but cannot see the account\'s usage or bill, so Azure spend is checked against our ledger alone and anything spent outside the door (another script, a colleague, Speech Studio) is invisible. Known limit, said once and not raised again. What would switch the provider check on: a reader in liveUsageReaders on Azure Monitor (the Speech resource\'s SynthesizedCharacters metric) or Azure Cost Management (the Speech meter\'s cost this cycle), plus the credential it needs — an Entra service principal (AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET) granted Monitoring Reader or Cost Management Reader on the subscription, and AZURE_SPEECH_RESOURCE_ID naming the resource.',
  abair: 'ABAIR is a free daily allowance (8 tokens per character against the key\'s daily token cap), not spend. Its own GET /v4/apikey/status reports tokens_spent_today but is not read here, so the fair-use guard counts our ledger alone. Known limit, said once.',
  cartesia: 'Cartesia shows account usage (/usage/credits) only to an ADMIN key, and this estate has only the normal key (401) — so Cartesia spend is checked against our ledger alone and anything spent outside the door (another script, a colleague, the playground) is invisible. Known limit, said once and not raised again; set CARTESIA_ADMIN_API_KEY (play.cartesia.ai/keys/admin) and the provider check switches on by itself.',
})
const NO_READER_LIMIT = 'no provider-usage reader is configured, so its spend is checked against our ledger alone and anything spent outside the door is invisible. Known limit, said once and not raised again; a reader for it in liveUsageReaders (and the credential that reader needs) switches the provider check on.'
const DEFAULT_DIVERGENCE = Object.freeze({ factor: 1.25, slackChars: 20_000, checkEveryMinutes: 10, unverifiedAllowanceChars: 20_000, retryUnreadableMinutes: 1 })
/** A job raise names its job the way the estate writes it: "#578". */
const JOB_TOKEN = /^#\d+$/
/** Does a call's job text (ctx.job / TTS_SPEND_JOB) belong to this job token? "#578" matches "... (job #578)" and "#578·I", never "#5780". */
function jobMatches(jobText, token) {
  if (!jobText || !token) return false
  return new RegExp(`${token.replace('#', '#')}(?!\\d)`).test(String(jobText))
}
/**
 * COMMISSIONED WORK PASSES; ONLY RUNAWAYS STOP (Tom 2026-10-04, ruling
 * r-2026-10-04-the-tts-spend-guard-exists: "The guard is to protect runaways. Not work I've
 * commissioned"). Job #656 was refused by the (then) 3-sends repeat limit. A render whose job text names
 * a "#NNN" that is a LIVE surface job skips the repeat limit's low number and the automatic
 * per-provider / daily soft caps (JS dailyCap, and the DB's 1M automatic total cap (Tom 2026-10-07; was 260k) via
 * limits.commissioned). It still meets the hard daily ceiling (1,000,000 in tts_spend_reserve) and
 * a repeat ceiling of its own — 10 identical sends in 24h is a loop, not a commission.
 * It asks the surface for status=running only (unfiltered is ~12.8MB; filtered ~2ms). The checker verifies ONLY that the #NNN names a live surface job (GET /api/jobs rows carry
 * job = the #NNN), never trusting the string alone; it does not verify the job commissioned
 * this particular render. That is the accepted trade-off (Watson): the 10-repeat limit and the
 * 1M ceiling remain the runaway stops. An unreachable surface means unattributed limits apply.
 */
const COMMISSIONED_REPEAT_MAX = 10
const COMMISSIONED_CACHE_MS = 15_000
function surfaceCommissionChecker({ surface = process.env.CS_SURFACE || 'http://localhost:4317', now = () => Date.now(), fetchImpl = (...a) => fetch(...a) } = {}) {
  let cache = { at: -Infinity, live: new Set() }
  return async function isCommissioned(jobText) {
    const nums = [...String(jobText || '').matchAll(/#(\d+)(?!\d)/g)].map(m => Number(m[1]))
    if (!nums.length) return false
    if (now() - cache.at >= COMMISSIONED_CACHE_MS) {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 3000)
      try {
        const r = await fetchImpl(`${surface}/api/jobs?owner=all&status=running`, { signal: ctl.signal })
        if (!r.ok) return false
        const body = await r.json()
        cache = { at: now(), live: new Set((body.jobs || []).filter(j => j && j.status === 'running' && Number.isFinite(Number(j.job))).map(j => Number(j.job))) }
      } catch { return false } finally { clearTimeout(t) }
    }
    return nums.some(n => cache.live.has(n))
  }
}
/**
 * JOB HOLDS (cs #502·AK, r-2026-11-22-once-an-audio-job-is-agreed): an agreed batch reserves its size once and draws
 * per clip (ops/sql/20261122-tts-spend-job-holds.sql). A hold stops counting after this long without a draw or a
 * heartbeat, so a crashed job cannot hold the day's budget; Popty's batch route heartbeats every JOB_HOLD_HEARTBEAT_MS.
 */
const JOB_HOLD_STALE_MS = 5 * 60_000
const JOB_HOLD_HEARTBEAT_MS = 60_000
const JOB_HOLD_MAX_TTL_SECONDS = 7200
/** How long a read of a job's spend today is reused before the ledger is asked again. */
const JOB_SPEND_CACHE_MS = 30_000
/** A raise may not be dated further out than this: raises expire on their own. */
const RAISE_MAX_DAYS = 31

/**
 * Which way is LOOSER for each limit — a value on the loose side of the
 * baseline needs a signed raise. cycleStartDay loosens in either direction (a
 * wrong reset day resets the count mid-cycle), so any change needs signing.
 */
const LOOSER = {
  monthlyPoolChars: 'higher', dailyCapChars: 'higher', alertDailyChars: 'higher', stopAtShareOfPool: 'higher', cycleStartDay: 'any',
  maxPerKey: 'higher', windowHours: 'lower',
  factor: 'higher', slackChars: 'higher', checkEveryMinutes: 'higher', unverifiedAllowanceChars: 'higher', retryUnreadableMinutes: 'higher',
}

const REPO_ROOT = path.resolve(__dirname, '..', '..')
const COMMITTED_BUDGET_PATH = path.join(REPO_ROOT, 'ops', 'tts-spend-budgets.json')

function defaultMirrorPath() {
  if (process.env.TTS_SPEND_LEDGER) return process.env.TTS_SPEND_LEDGER
  // Tests never write the host's real mirror.
  if (process.env.VITEST) return path.join(os.tmpdir(), `tts-spend-ledger-test-${process.pid}.jsonl`)
  return path.join(os.homedir(), '.local', 'state', 'ssi-tts-spend', 'ledger.jsonl')
}

class TtsSpendGuardError extends Error {
  constructor(code, message, detail = {}) {
    super(`TTS spend guard (402) ${code}: ${message}`)
    this.name = 'TtsSpendGuardError'
    this.code = code
    this.detail = detail
    reportBlocked(code, message, detail)
  }
}

// cs #542·AS: every refusal also lands in the command surface's one blocked-and-why log (GET :4317/api/blocked).
// Fire-and-forget, never throws, never delays the refusal it reports on.
function reportBlocked(code, message, detail) {
  try {
    const job = (String((detail && detail.job) || process.env.PGAPPNAME || '').match(/#?\d{1,5}\b/) || [])[0]
      || ((process.env.CS_SCRATCH || '').split('/').pop() || '').replace(/^cs-/, '') || null
    const body = JSON.stringify({ origin: 'popty', rule: 'tts-spend-guard', kind: String(code).toLowerCase(), job,
      what: `${job ? `[job ${job}] ` : ''}TTS render refused (${code}): ${String(message)}`.slice(0, 480) })
    const { spawn } = require('child_process')
    spawn('/usr/bin/curl', ['-s', '-m', '3', '-o', '/dev/null', '-X', 'POST', 'http://localhost:4317/api/blocked',
      '-H', 'Content-Type: application/json', '-d', body], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
  } catch { /* best effort */ }
}

// ─── Small pure helpers ─────────────────────────────────────────────────────

/** The loop key's text: case, punctuation and spacing do not make a new line. */
function repeatTextKey(text) {
  const t = String(text || '').normalize('NFC')
  // a trailing question mark is part of the line (Tom 2026-10-13); the same rule as text-normalize.cjs
  return repeatTextKeyBare(t) + (/[?？][.!?。？！\s]*$/.test(t) ? '?' : '')
}
function repeatTextKeyBare(t) {
  return t.toLowerCase()
    .replace(/[\s ]+/g, ' ')
    .replace(/[.,!?;:"'“”‘’()\[\]{}…—–\-।॥¿¡。？！、，]/g, '')
    .trim()
}
/** A native speed other than 1 is a different recording of the same words (trial renders, job #751), so it is part of the key.
 *  Absent/1 adds nothing, so every existing key is unchanged. */
function speedKeyPart(speed) {
  const n = Number(speed)
  return speed == null || !Number.isFinite(n) || n === 1 ? '' : `|speed=${n}`
}
/** A trial's named ElevenLabs model other than the house one (job #23) is a different recording; absent/house adds nothing. */
function modelKeyPart(model) {
  return !model || model === 'eleven_multilingual_v2' ? '' : `|model=${model}`
}
function repeatKey(provider, voiceId, text, speed, model) {
  return crypto.createHash('sha1').update(`${provider}|${voiceId || '?'}|${repeatTextKey(text)}${speedKeyPart(speed)}${modelKeyPart(model)}`).digest('hex').slice(0, 20)
}
function textHash(text) {
  return crypto.createHash('sha1').update(String(text || '')).digest('hex').slice(0, 16)
}
// Refusals that hold until the billing cycle resets: alerted once per caller per cycle.
const CYCLE_STOPS = new Set(['POOL_SHARE', 'PROVIDER_POOL'])
/**
 * TOM'S STOP (job #676, Tom 2026-09-28 23:40Z: "stop ALL audio generation").
 * One row with provider '*' in tts_spend_trips refuses every reservation, every
 * provider, every host (ops/sql/20260928-tts-spend-tom-stop.sql). The switch is
 * tools/tts-stop.cjs; only Tom lifts it.
 */
const STOPPED_BY_TOM = 'STOPPED_BY_TOM'
/**
 * THE DAILY TOTAL CAP IN FORCE: 1,000,000 characters per UTC day, summed over
 * every provider (Tom 2026-10-07, job #147, ruling
 * r-2026-10-07-tts-daily-cap-is-a-runaway: a runaway guard far above the monthly
 * average, not the average itself). It resets at 00:00 UTC. Above it, only a
 * Tom-signed raise or approval counts, and nothing passes the hard ceiling
 * (TOTAL_DAILY_CEILING_CHARS below).
 *
 * Enforced INSIDE tts_spend_reserve (last defined in
 * ops/sql/20261025-tts-spend-daily-rollup.sql: greatest(1000000, signed raise),
 * capped by the ceiling) — the guard passes no figure, so no caller, budget file
 * or job raise can loosen it. Only a signed raise naming Tom, a row in
 * tts_spend_total_cap_raises (tools/tts-cap.cjs raise). `node tools/tts-cap.cjs
 * status` prints the cap in force. The memory store below mirrors it for tests.
 *
 * History (superseded, NOT the current figure): 50,000 (job #692, Tom
 * 2026-09-29 00:25Z) → 100,000 (Tom 2026-09-29 14:31Z, job #844) → 260,000
 * (ops/sql/20261003-tts-spend-total-cap-260k.sql) → 1,000,000 (job #147,
 * ops/sql/20261007-tts-spend-base-1m.sql).
 */
const DAILY_TOTAL_CAP = 'DAILY_TOTAL_CAP'
const TOTAL_DAILY_CAP_CHARS = 1_000_000 // Tom 2026-10-07 (job #147): a runaway guard far above the monthly average, not the average itself; was 260,000
/**
 * THE TOM-APPROVED RUN TIER (job #913, Tom 2026-09-30 11:38Z: "If other people want
 * to generate audio, we still have 100,000 character cap. But if I am approving a
 * run, we can just go ahead and do it. It would probably be sensible to have a cap
 * at something like maybe 300,000"; raised to 1,000,000 by Tom's ruling r-2026-09-30-audio-automatic-cap-stays-100-000: automatic stays 100k for everyone, a run Tom approves may go to 1M/day"). A tts_spend_total_cap_raises row naming a job
 * ('#913') is Tom's approval for that one run: its calls spend from their own
 * allowance, never above this ceiling, and the automatic cap (1M since 2026-10-07) is counted without
 * them. Nothing — approved or not — takes a UTC day past the ceiling. Written only
 * by tools/tts-cap.cjs approve. Job #859 (Tom 2026-10-05): ceiling raised to 1,000,000, JS and DB together; was 300,000 (job #596)
 * (ops/sql/20261005-tts-spend-ceiling-1m.sql v_ceiling).
 */
const TOTAL_DAILY_CEILING_CHARS = 3_000_000 // Tom 2026-10-12 (jobs #813/#836: "We dont want to finish with some unspent"): hard ceiling over a Tom-signed run; the automatic cap stays 1M (ops/sql/20261012-tts-spend-ceiling-3m.sql)
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10)
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex')

/**
 * WHO HEARS ABOUT IT (cs #559, Tom 2026-12-26: "I don't like the idea of gate keeping other people"). Every alert is
 * written to the alerts file and the log. Tom gets a card only when real money beyond a prepaid plan would be spent, or
 * when usage passes the limit in force. This decides who is TOLD; it never changes what is refused.
 */
const LIMIT_SIGNER = /^\s*(?:watson\s+for\s+)?(?:tom|kai|imdad|nimesh|aran)\b/i
const signedByPerson = (by) => LIMIT_SIGNER.test(String(by || ''))
/** Prepaid or free, and the provider itself stops at zero: no raise here can cost money. */
const NEVER_OVERDRAWS = new Set(['elevenlabs', 'abair'])
/** A prepaid plan that bills past its end: only a bigger monthly pool goes beyond it (the overage line tells the rest). */
const PREPAID_WITH_OVERAGE = new Set(['cartesia'])
const isPayAsYouGo = (provider) => !NEVER_OVERDRAWS.has(provider) && !PREPAID_WITH_OVERAGE.has(provider)
/** Refusals that mean "usage passed a limit"; every other refusal is a fault or a rule, and is logged. */
const LIMIT_PASSED = new Set(['DAILY_CAP', 'POOL_SHARE', 'PROVIDER_POOL', 'PROVIDER_DIVERGENCE', 'REPEAT', 'DAILY_TOTAL_CAP'])

/** Why Tom should hear of a raise in force, or null when it only belongs in the log. Pure. */
function raiseNeedsTom(note) {
  if (note.kind === 'ignored') return null
  if (!signedByPerson(note.by)) return 'not recorded by Tom, Kai, Imdad, Nimesh or Aran'
  const provider = (/^providers\.(.+)$/.exec(note.label) || [])[1]
  if (!provider || note.field === 'alertDailyChars') return null
  if (isPayAsYouGo(provider)) return `${provider} has no prepaid plan, so this is real money`
  if (PREPAID_WITH_OVERAGE.has(provider) && note.field === 'monthlyPoolChars') return `past ${provider}'s prepaid plan, so this is real money`
  return null
}

/** The start (ms, UTC) of the billing cycle containing `ms`. */
function cycleStart(ms, startDay = 1) {
  const d = new Date(ms)
  const day = Math.max(1, Math.min(28, startDay | 0 || 1))
  let y = d.getUTCFullYear(); let m = d.getUTCMonth()
  if (d.getUTCDate() < day) { m -= 1; if (m < 0) { m = 11; y -= 1 } }
  return Date.UTC(y, m, day)
}

/** Is a raise block in force? { ok, why } — signed (by + why), dated, not expired, not too far out. */
function raiseInForce(r, nowMs) {
  if (!r || typeof r !== 'object') return { ok: false, why: 'no raise' }
  if (!r.by || !r.why || !r.until) return { ok: false, why: 'a raise needs by, why and until' }
  const until = Date.parse(r.until)
  if (!Number.isFinite(until)) return { ok: false, why: `until "${r.until}" is not a date` }
  if (until <= nowMs) return { ok: false, why: `expired ${r.until}`, expired: true }
  if (until - nowMs > RAISE_MAX_DAYS * 86400e3) return { ok: false, why: `until ${r.until} is more than ${RAISE_MAX_DAYS} days out — raises must expire` }
  return { ok: true }
}

const isLooser = (field, value, base) => {
  const dir = LOOSER[field]
  if (typeof value !== 'number' || !Number.isFinite(value)) return true   // garbage is never accepted
  if (dir === 'higher') return value > base
  if (dir === 'lower') return value < base
  return value !== base
}

/**
 * Merge one block of limits over its committed baseline. Tightening is free;
 * loosening needs `raise` in force (fields named inside the raise block, or the
 * legacy `raise.share` for stopAtShareOfPool). Returns { limits, notes }.
 */
function applyLimits(base, block, nowMs, label) {
  const limits = { ...base }
  const notes = []
  const raise = block && block.raise
  const rs = raise ? raiseInForce(raise, nowMs) : { ok: false }
  const requested = { ...(block || {}) }
  delete requested.raise
  if (raise) {
    for (const [k, v] of Object.entries(raise)) if (k in LOOSER) requested[k] = v
    if (typeof raise.share === 'number') requested.stopAtShareOfPool = raise.share
  }
  // overageAllowed (a provider whose allowance may be overrun, no cycle stop) can be switched OFF freely — that is a tightening; never on.
  if (requested.overageAllowed === false && base.overageAllowed) limits.overageAllowed = false
  for (const [k, v] of Object.entries(requested)) {
    if (!(k in LOOSER)) continue
    if (!(k in base)) continue
    if (!isLooser(k, v, base[k])) { limits[k] = v; continue }
    const raisedHere = raise && (k in raise || (k === 'stopAtShareOfPool' && typeof raise.share === 'number'))
    if (raisedHere && rs.ok && typeof v === 'number' && Number.isFinite(v)) { limits[k] = v; notes.push({ kind: 'raise', label, field: k, value: v, by: raise.by, why: raise.why, until: raise.until }); continue }
    notes.push({ kind: 'ignored', label, field: k, value: v, why: raisedHere ? rs.why : 'looser than the committed baseline without a signed raise', expired: !!(raisedHere && rs.expired) })
  }
  if (limits.stopAtShareOfPool > 1) limits.stopAtShareOfPool = 1
  return { limits, notes }
}

/** The stop share in force for a provider now (kept for callers of #425's API). */
function effectiveStopShare(budget, nowMs) {
  const base = budget.stopAtShareOfPool ?? 0.5
  const r = budget.raise
  if (!r || typeof r.share !== 'number') return { share: base, raised: false }
  const rs = raiseInForce(r, nowMs)
  if (!rs.ok) return { share: base, raised: false, expired: !!rs.expired }
  return { share: Math.min(1, r.share), raised: true, by: r.by, until: r.until }
}

/**
 * Read the limits in force: the committed baseline, then the budget file.
 * `budgetPath` null = baseline only (tests). An override path from the env is
 * honoured only when the file carries a signed, in-date `signed` block;
 * otherwise the committed file is read instead and a note says why.
 */
function loadLimits({ budgetPath, envOverride, nowMs }) {
  const notes = []
  let file = {}
  let source = budgetPath
  if (envOverride) {
    const f = readBudgetFile(envOverride)
    const rs = raiseInForce(f.signed, nowMs)
    if (rs.ok) { file = f; source = envOverride; notes.push({ kind: 'override', label: 'file', value: envOverride, by: f.signed.by, why: f.signed.why, until: f.signed.until }) }
    else { notes.push({ kind: 'ignored', label: 'file', field: 'TTS_SPEND_BUDGETS', value: envOverride, why: `an override budget file must carry signed: { by, why, until } in date (${rs.why}) — using the committed file`, expired: !!rs.expired }); source = budgetPath }
  }
  if (source === budgetPath && budgetPath && fs.existsSync(budgetPath)) file = readBudgetFile(budgetPath)
  const providers = {}
  const names = new Set([...Object.keys(DEFAULT_BUDGETS), ...Object.keys(file.providers || {})])
  for (const p of names) {
    const { limits, notes: n } = applyLimits(DEFAULT_BUDGETS[p] || UNKNOWN_PROVIDER_BUDGET, (file.providers || {})[p], nowMs, `providers.${p}`)
    // A RETIRED provider (Tom 2026-09-28, job #575: "We don't use Eleven Labs
    // any more"): the budget file names it with a reason, and every call to it
    // is refused before the ledger is touched. Switching a provider off is a
    // tightening, so it needs no signature; switching it back on is deleting it.
    const block = (file.providers || {})[p]
    if (block && typeof block.retired === 'string' && block.retired.trim()) limits.retired = block.retired.trim()
    providers[p] = limits; notes.push(...n)
  }
  const rep = applyLimits(DEFAULT_REPEAT, file.repeat, nowMs, 'repeat'); notes.push(...rep.notes)
  const div = applyLimits(DEFAULT_DIVERGENCE, file.divergence, nowMs, 'divergence'); notes.push(...div.notes)
  // A standing HOLD (Tom 2026-09-28, job #569: "there should be no big audio
  // jobs going at all"): the budget file lowers every daily cap to a small-job
  // ceiling and names who lifts it. Its message rides every DAILY_CAP refusal,
  // so whoever hits the cap reads that the answer is Tom's go, not a workaround.
  // Tom 2026-09-28 (job #570): the hold's limit is ONE daily figure across every
  // provider together (Cartesia + Azure + the rest), not per provider — so the
  // hold may carry combinedDailyCapChars, checked against the sum of today's
  // spend on all of them. Each provider's own dailyCapChars stays the atomic
  // backstop; the combined sum is read, not locked, so concurrent hosts can
  // overshoot it by at most one in-flight clip each.
  let combined = file.hold && Number.isFinite(file.hold.combinedDailyCapChars) && file.hold.combinedDailyCapChars > 0 ? file.hold.combinedDailyCapChars : null
  // A LOOSER combined cap counts only as a signed, dated, expiring raise (hold.raise = { combinedDailyCapChars, by, why, until }), exactly like a provider raise (lane review #874):
  // a plain looser value in hold.combinedDailyCapChars would never expire. Expired/unsigned raises are ignored and noted; the baseline above holds.
  if (file.hold && file.hold.raise) {
    const hr = file.hold.raise, rs = raiseInForce(hr, nowMs)
    if (rs.ok && Number.isFinite(hr.combinedDailyCapChars) && hr.combinedDailyCapChars > 0) { combined = Math.max(combined || 0, hr.combinedDailyCapChars); notes.push({ kind: 'raise', label: 'hold', field: 'combinedDailyCapChars', value: hr.combinedDailyCapChars, by: hr.by, why: hr.why, until: hr.until }) }
    else notes.push({ kind: 'ignored', label: 'hold', field: 'combinedDailyCapChars', value: hr.combinedDailyCapChars, why: rs.ok ? 'a combined raise needs a positive combinedDailyCapChars' : rs.why, expired: !!rs.expired })
  }
  const hold = file.hold && typeof file.hold.message === 'string' ? { by: file.hold.by || null, since: file.hold.since || null, message: file.hold.message, combinedDailyCapChars: combined } : null
  // JOB-SCOPED RAISES (Tom 2026-09-28, job #578): Tom's explicit go for ONE
  // job above the daily cap must not become a looser cap for everybody. A raise
  // here names the job ("#578") and a character allowance of its OWN for today;
  // that job's calls draw on the allowance instead of the daily caps, and every
  // other caller is checked as though the job's spend today had never happened
  // (its caps are lifted by exactly what the job has spent). So Tom's go cannot
  // starve a job he triggers later the same day, and nothing else gets looser.
  // Signed, dated and expiring like every raise; a malformed one is ignored and alerted.
  const jobRaises = []
  for (const r of Array.isArray(file.jobRaises) ? file.jobRaises : []) {
    const rs = raiseInForce(r, nowMs)
    const shaped = r && typeof r.job === 'string' && JOB_TOKEN.test(r.job.trim()) && Number.isFinite(r.extraDailyChars) && r.extraDailyChars > 0
    if (rs.ok && shaped) {
      jobRaises.push({ job: r.job.trim(), extraDailyChars: r.extraDailyChars, by: r.by, why: r.why, until: r.until })
      notes.push({ kind: 'raise', label: `jobRaises[${r.job.trim()}]`, field: 'extraDailyChars', value: r.extraDailyChars, by: r.by, why: r.why, until: r.until })
    } else {
      notes.push({ kind: 'ignored', label: 'jobRaises', field: String(r && r.job), value: r && r.extraDailyChars, why: rs.ok ? 'a job raise needs job "#NNN" and a positive extraDailyChars' : rs.why, expired: !!rs.expired })
    }
  }
  // REPEAT EXEMPTIONS (Tom 2026-09-29, job #700): Tom's explicit go for ONE job to
  // send named lines past the per-words repeat cap, a fixed number of times each
  // (default once) and no more. It does not touch the repeat cap for anybody else
  // or any other line, and it never touches the daily/total caps. Must be signed
  // by Tom, dated and expiring; anything else is ignored and alerted.
  const repeatExemptions = []
  for (const r of Array.isArray(file.repeatExemptions) ? file.repeatExemptions : []) {
    const rs = raiseInForce(r, nowMs)
    const shaped = r && typeof r.job === 'string' && JOB_TOKEN.test(r.job.trim()) && Array.isArray(r.texts) && r.texts.length > 0 && r.texts.every(t => typeof t === 'string' && t.trim())
    const byTom = r && typeof r.by === 'string' && /^\s*tom\b/i.test(r.by)
    if (rs.ok && shaped && byTom) {
      const maxCallsPerText = Number.isInteger(r.maxCallsPerText) && r.maxCallsPerText > 0 ? r.maxCallsPerText : 1
      repeatExemptions.push({ job: r.job.trim(), texts: new Set(r.texts.map(repeatTextKey)), maxCallsPerText, since: Number.isFinite(Date.parse(r.since)) ? Date.parse(r.since) : 0, by: r.by, why: r.why, until: r.until })
      notes.push({ kind: 'raise', label: `repeatExemptions[${r.job.trim()}]`, field: 'texts', value: r.texts.length, by: r.by, why: r.why, until: r.until })
    } else {
      notes.push({ kind: 'ignored', label: 'repeatExemptions', field: String(r && r.job), value: r && Array.isArray(r.texts) ? r.texts.length : 0, why: !rs.ok ? rs.why : !byTom ? 'a repeat exemption must be signed by Tom' : 'a repeat exemption needs job "#NNN" and a non-empty texts list', expired: !!rs.expired })
    }
  }
  // An expired raise is simply over: the baseline holds and it is never listed again (cs #559).
  return { providers, repeat: rep.limits, divergence: div.limits, notes: notes.filter(n => !n.expired), source, hold, jobRaises, repeatExemptions }
}
function readBudgetFile(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch (e) {
    throw new TtsSpendGuardError('CONFIG', `budget file ${p} is unreadable (${e.message}) — refusing to render without a budget`)
  }
}

// ─── Ledger stores ──────────────────────────────────────────────────────────
//
// A store is { reserve(req) → { ok, id?, code?, message?, today, cycle, seen },
// settle(id, status, note), trip(provider, code, message), totals(provider,
// cycleStartDay) → { today, cycle, tripped } }. reserve MUST be atomic: its
// check and its insert cannot interleave with another reserve for the same
// provider, in this process or any other.

/**
 * A RAISED JOB'S SPEND TODAY COUNTS ITS LIVE HOLDS (Fable review #756·AK fix 6): jobToday adds the undrawn remainder of
 * the job's live holds to its ledger rows, so a signed raise's allowance sees chars a batch has taken but not yet drawn
 * (cached 30 s in the guard; a ledger-only read forgot them once the cache refreshed). Before the job-holds migration
 * the table does not exist, so no hold can either: an undefined-table error reads as zero held. Any other error is
 * thrown and the guard refuses (LEDGER), as for the ledger read itself.
 */
function holdsTableMissing(e) {
  const code = e && e.code
  return code === '42P01' || code === 'PGRST205' || /tts_spend_job_holds.*(does not exist|schema cache)/i.test(String(e && e.message))
}

/**
 * The authoritative store: the shared DB over PostgREST (service role). Every
 * host that renders reads and writes the same rows.
 */
function supabaseSpendStore({ client, url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY } = {}) {
  let c = client
  const db = () => {
    if (c) return c
    if (!url || !key) throw new Error('no spend ledger database: SUPABASE_URL and a service-role key are not set')
    const { createClient } = require('@supabase/supabase-js')
    c = createClient(url, key, { auth: { persistSession: false } })
    return c
  }
  const rpc = async (fn, args) => {
    const { data, error } = await db().rpc(fn, args)
    if (error) throw new Error(`${fn}: ${error.message}${error.code === 'PGRST202' ? ' — has ops/sql/20260927-tts-spend-ledger.sql been applied?' : ''}`)
    return data
  }
  return {
    kind: 'supabase',
    async reserve(r) { return rpc('tts_spend_reserve', reserveArgs(r)) },
    // JOB HOLDS (cs #502·AK): ops/sql/20261122-tts-spend-job-holds.sql. Called only by Popty's batch route, behind TTS_SPEND_JOB_HOLDS.
    async jobReserve(r) { return rpc('tts_spend_job_reserve', jobReserveArgs(r)) },
    async jobDraw(r) { return rpc('tts_spend_job_draw', jobDrawArgs(r)) },
    async jobRelease(holdId, note) { return rpc('tts_spend_job_release', { p_hold_id: holdId, p_note: note || null }) },
    async jobHeartbeat(holdId) { return rpc('tts_spend_job_heartbeat', { p_hold_id: holdId }) },
    async settle(id, status, note) { await rpc('tts_spend_settle', { p_id: id, p_status: status, p_note: note || null }) },
    async trip(provider, code, message) { await rpc('tts_spend_trip', { p_provider: provider, p_code: code, p_message: message, p_host: os.hostname() }) },
    async totals(provider, cycleStartDay) { return rpc('tts_spend_totals', { p_provider: provider, p_cycle_start_day: cycleStartDay }) },
    /** Chars spent today (UTC) under a job token, by provider. Paged: a job's day can be thousands of rows. */
    async jobToday(token) {
      const from = new Date(Date.parse(dayKey(Date.now()) + 'T00:00:00Z')).toISOString()
      const byProvider = {}
      for (let off = 0; ; off += 1000) {
        const { data, error } = await db().from('tts_spend_ledger').select('provider,chars,job').gte('at', from).ilike('job', `%${token}%`).order('id').range(off, off + 999)
        if (error) throw new Error(`tts_spend_ledger: ${error.message}`)
        for (const r of data || []) if (jobMatches(r.job, token)) byProvider[r.provider] = (byProvider[r.provider] || 0) + (Number(r.chars) || 0)
        if (!data || data.length < 1000) break
      }
      const nowIso = new Date().toISOString()
      const { data: held, error: heldErr } = await db().from('tts_spend_job_holds').select('provider,job,reserved_chars,drawn_chars')
        .is('released_at', null).eq('day', dayKey(Date.now())).gt('expires_at', nowIso).gt('heartbeat_at', new Date(Date.now() - JOB_HOLD_STALE_MS).toISOString()).ilike('job', `%${token}%`)
      if (heldErr && !holdsTableMissing(heldErr)) throw new Error(`tts_spend_job_holds: ${heldErr.message}`)
      for (const r of held || []) if (jobMatches(r.job, token)) byProvider[r.provider] = (byProvider[r.provider] || 0) + Math.max(0, (Number(r.reserved_chars) || 0) - (Number(r.drawn_chars) || 0))
      return byProvider
    },
    /** Calls under a job token today on ONE repeat key (a repeat exemption's once-each count). */
    async keyJobCallsToday(key, token, sinceMs = 0) {
      const from = new Date(Math.max(sinceMs, Date.parse(dayKey(Date.now()) + 'T00:00:00Z'))).toISOString()
      const { data, error } = await db().from('tts_spend_ledger').select('job').gte('at', from).eq('repeat_key', key).eq('kind', 'call').ilike('job', `%${token}%`)
      if (error) throw new Error(`tts_spend_ledger: ${error.message}`)
      return (data || []).filter(r => jobMatches(r.job, token)).length
    },
  }
}

/** The same functions over a direct Postgres connection (node-postgres pool). */
function pgSpendStore({ pool, connectionString = process.env.DATABASE_URL } = {}) {
  let p = pool
  const db = () => {
    if (p) return p
    if (!connectionString) throw new Error('no spend ledger database: DATABASE_URL is not set')
    const { Pool } = require('pg')
    p = new Pool({ connectionString, max: 4 })
    return p
  }
  const call = async (sql, vals) => (await db().query(sql, vals)).rows[0]
  return {
    kind: 'pg',
    async reserve(r) {
      const a = reserveArgs(r)
      const row = await call('select public.tts_spend_reserve($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) as r',
        [a.p_provider, a.p_voice, a.p_chars, a.p_repeat_key, a.p_text_hash, a.p_course, a.p_job, a.p_language, a.p_attempt, a.p_host, a.p_pid,
          a.p_daily_cap, a.p_cycle_start_day, a.p_cycle_cap, a.p_repeat_max, a.p_repeat_window_hours, a.p_limits])
      return row.r
    },
    async settle(id, status, note) { await call('select public.tts_spend_settle($1,$2,$3)', [id, status, note || null]) },
    async jobReserve(r) {
      const a = jobReserveArgs(r)
      return (await call('select public.tts_spend_job_reserve($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) as r',
        [a.p_provider, a.p_course, a.p_job, a.p_roles, a.p_grant_id, a.p_rerecord, a.p_chars, a.p_ttl_seconds, a.p_host, a.p_pid, a.p_daily_cap, a.p_cycle_start_day, a.p_cycle_cap, a.p_limits])).r
    },
    async jobDraw(r) {
      const a = jobDrawArgs(r)
      return (await call('select public.tts_spend_job_draw($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) as r',
        [a.p_hold_id, a.p_provider, a.p_voice, a.p_chars, a.p_repeat_key, a.p_text_hash, a.p_language, a.p_attempt, a.p_host, a.p_pid, a.p_cycle_start_day, a.p_repeat_max, a.p_repeat_window_hours])).r
    },
    async jobRelease(holdId, note) { return (await call('select public.tts_spend_job_release($1,$2) as r', [holdId, note || null])).r },
    async jobHeartbeat(holdId) { return (await call('select public.tts_spend_job_heartbeat($1) as r', [holdId])).r },
    async trip(provider, code, message) { await call('select public.tts_spend_trip($1,$2,$3,$4)', [provider, code, message, os.hostname()]) },
    async totals(provider, cycleStartDay) { return (await call('select public.tts_spend_totals($1,$2) as t', [provider, cycleStartDay])).t },
    async jobToday(token) {
      const { rows } = await db().query(`select provider, job, chars from public.tts_spend_ledger where at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' and job like $1`, [`%${token}%`])
      const byProvider = {}
      for (const r of rows) if (jobMatches(r.job, token)) byProvider[r.provider] = (byProvider[r.provider] || 0) + (Number(r.chars) || 0)
      let held = []
      try {
        held = (await db().query(`select provider, job, greatest(reserved_chars - drawn_chars, 0) as chars from public.tts_spend_job_holds
          where released_at is null and day = (now() at time zone 'UTC')::date and expires_at > now() and heartbeat_at > now() - public.tts_spend_hold_stale_after() and job like $1`, [`%${token}%`])).rows
      } catch (e) { if (!holdsTableMissing(e)) throw e }
      for (const r of held) if (jobMatches(r.job, token)) byProvider[r.provider] = (byProvider[r.provider] || 0) + (Number(r.chars) || 0)
      return byProvider
    },
    async keyJobCallsToday(key, token, sinceMs = 0) {
      const { rows } = await db().query(`select job from public.tts_spend_ledger where at >= greatest(date_trunc('day', now() at time zone 'UTC') at time zone 'UTC', $3::timestamptz) and repeat_key = $1 and kind = 'call' and job like $2`, [key, `%${token}%`, new Date(sinceMs).toISOString()])
      return rows.filter(r => jobMatches(r.job, token)).length
    },
    end() { return p && p.end() },
  }
}

function reserveArgs(r) {
  return {
    p_provider: r.provider, p_voice: r.voice, p_chars: r.chars, p_repeat_key: r.key, p_text_hash: r.textHash,
    p_course: r.course, p_job: r.job, p_language: r.language, p_attempt: r.attempt, p_host: os.hostname(), p_pid: process.pid,
    p_daily_cap: r.dailyCap != null ? r.dailyCap : r.limits.dailyCapChars, p_cycle_start_day: r.limits.cycleStartDay, p_cycle_cap: r.limits.cycleCapChars,
    p_repeat_max: r.limits.maxPerKey, p_repeat_window_hours: r.limits.windowHours, p_limits: r.limits,
  }
}

function jobReserveArgs(r) {
  return {
    p_provider: r.provider, p_course: r.course, p_job: r.job, p_roles: r.roles || null, p_grant_id: r.grantId ?? null, p_rerecord: !!r.rerecord,
    p_chars: r.chars, p_ttl_seconds: r.ttlSeconds, p_host: os.hostname(), p_pid: process.pid,
    p_daily_cap: r.dailyCap != null ? r.dailyCap : r.limits.dailyCapChars, p_cycle_start_day: r.limits.cycleStartDay, p_cycle_cap: r.limits.cycleCapChars, p_limits: r.limits,
  }
}
function jobDrawArgs(r) {
  return {
    p_hold_id: r.holdId, p_provider: r.provider, p_voice: r.voice, p_chars: r.chars, p_repeat_key: r.key, p_text_hash: r.textHash,
    p_language: r.language, p_attempt: r.attempt, p_host: os.hostname(), p_pid: process.pid,
    p_cycle_start_day: r.cycleStartDay, p_repeat_max: r.maxPerKey, p_repeat_window_hours: r.windowHours,
  }
}

/**
 * In-memory store with the SQL function's semantics, for tests. Stores are
 * shared by name, so two guards given the same ledgerPath see one ledger (the
 * way two hosts see one DB). reserve is synchronous inside, so it is atomic
 * within the process — the property the DB lock gives across processes.
 */
const memoryStores = new Map()
function memorySpendStore({ name, now = () => Date.now() } = {}) {
  if (name && memoryStores.has(name)) return memoryStores.get(name)
  const rows = []; const trips = new Map(); const limitLog = []; const totalCapRaises = []
  const sum = (provider, fromMs) => rows.filter(r => r.provider === provider && r.at >= fromMs).reduce((n, r) => n + r.chars, 0)
  const holds = []
  /** A hold counts while unreleased, in date, of today's UTC day, and drawn or heartbeated in the last 5 minutes (tts_spend_held). */
  const holdLive = (hd, t) => hd.releasedAt == null && hd.day === dayKey(t) && hd.expiresAt > t && hd.heartbeatAt > t - JOB_HOLD_STALE_MS
  const held = (provider, jobToken, t) => holds.filter(hd => holdLive(hd, t) && (!provider || hd.provider === provider) && (!jobToken || jobMatches(hd.job, jobToken))).reduce((n, hd) => n + Math.max(0, hd.reserved - hd.drawn), 0)
  const stopRefusal = () => { const tr = trips.get('*'); return { ok: false, code: 'STOPPED_BY_TOM', message: `audio generation stopped by Tom since ${tr.at}: ${tr.message}. Only Tom lifts it` } }
  const tripRefusal = (provider) => { const tr = trips.get(provider); return { ok: false, code: 'TRIPPED', message: `renders are stopped for ${provider} since ${tr.at}: ${tr.message}. Clear: delete the trip row once a human has looked` } }
  /** The cap tiers, shared by a per-call reserve and a job hold — mirrors tts_spend_reserve, hold remainders included. */
  function capCheck(r, t, seen) {
    const dayStart = Date.parse(dayKey(t) + 'T00:00:00Z')
    const today = sum(r.provider, dayStart) + held(r.provider, null, t)
    const cycle = sum(r.provider, cycleStart(t, r.limits.cycleStartDay)) + held(r.provider, null, t)
    const dailyCap = r.dailyCap != null ? r.dailyCap : r.limits.dailyCapChars
    // Two tiers under one ceiling — mirrors tts_spend_reserve (ops/sql/20260930-tts-spend-tom-approved-run.sql).
    const signed = (x) => /^\s*tom\b/i.test(x.by) && x.why && x.until > t && x.until <= x.at + 31 * 86400e3
    const todays = rows.filter(x => x.kind === 'call' && x.at >= dayStart)
    const total = todays.reduce((n, x) => n + x.chars, 0) + held(null, null, t)
    const approvals = totalCapRaises.filter(x => x.job && signed(x))
    const raised = totalCapRaises.filter(x => !x.job && signed(x)).reduce((m, x) => Math.max(m, x.capChars), 0)
    const approvedAll = todays.filter(x => approvals.some(a => jobMatches(x.job, a.job))).reduce((n, x) => n + x.chars, 0)
      + holds.filter(hd => holdLive(hd, t) && approvals.some(a => jobMatches(hd.job, a.job))).reduce((n, hd) => n + Math.max(0, hd.reserved - hd.drawn), 0)
    const approval = approvals.filter(a => jobMatches(r.job, a.job)).sort((a, b) => b.capChars - a.capChars)[0]
    const ceiling = store.totalCeilingChars
    if (total + r.chars > ceiling) return { ok: false, code: DAILY_TOTAL_CAP, today, cycle, seen, total, cap: ceiling, message: `the hard daily ceiling is reached (${total} chars spent today across all providers, this call is ${r.chars}, the ceiling is ${ceiling} even for a Tom-approved run; UTC day). Do not retry and do not split the job` }
    if (approval) {
      const here = todays.filter(x => jobMatches(x.job, approval.job)).reduce((n, x) => n + x.chars, 0) + held(null, approval.job, t)
      const cap = Math.min(approval.capChars, ceiling)
      if (here + r.chars > cap) return { ok: false, code: DAILY_TOTAL_CAP, today, cycle, seen, total: here, cap, message: `Tom-approved run ${approval.job} has spent ${here} chars today; this call (${r.chars}) would pass its approval of ${cap} (by ${approval.by}, until ${new Date(approval.until).toISOString()}; UTC day). Do not retry and do not split the job` }
    } else if (!r.limits.commissioned) {
      const totalCap = Math.min(ceiling, Math.max(store.totalCapChars, raised))
      const auto = total - approvedAll
      if (auto + r.chars > totalCap) return { ok: false, code: DAILY_TOTAL_CAP, today, cycle, seen, total: auto, cap: totalCap, message: `daily audio cap reached; only Tom can approve more (${auto} chars spent today across all providers outside Tom-approved runs, this call is ${r.chars}, the cap is ${totalCap}; UTC day). Do not retry and do not split the job` }
    }
    if (today + r.chars > dailyCap) return { ok: false, code: 'DAILY_CAP', today, cycle, seen, message: `today's ${r.provider} spend is ${today} chars; this call (${r.chars}) would pass the daily cap of ${dailyCap}` }
    if (cycle + r.chars > r.limits.cycleCapChars) return { ok: false, code: 'POOL_SHARE', today, cycle, seen, message: `this cycle's ${r.provider} spend is ${cycle} chars; this call (${r.chars}) would pass the cycle stop of ${r.limits.cycleCapChars}` }
    return { ok: true, today, cycle }
  }
  const store = {
    kind: 'memory', rows, trips, limitLog, totalCapRaises, holds,
    /** Test knob: the re-record grants a job hold checks (tts_rerecord_permissions rows, with used = permitted uses). */
    rerecordGrants: [],
    /** Test knobs: older tests spend far more than 50k in one day to exercise the per-provider caps, so they lift these on their own store. */
    totalCapChars: TOTAL_DAILY_CAP_CHARS,
    totalCeilingChars: TOTAL_DAILY_CEILING_CHARS,
    async reserve(r) {
      const t = now()
      // Tom's stop (job #676): a '*' trip stops every provider — mirrors tts_spend_reserve.
      if (trips.has('*')) return stopRefusal()
      if (trips.has(r.provider)) return tripRefusal(r.provider)
      const seen = r.key ? rows.filter(x => x.key === r.key && x.kind === 'call' && x.at >= t - r.limits.windowHours * 3600e3).length : 0
      const h = JSON.stringify(r.limits)
      if (limitLog.filter(l => l.provider === r.provider).pop()?.h !== h) limitLog.push({ provider: r.provider, h, limits: r.limits })
      const capped = capCheck(r, t, seen)
      if (!capped.ok) return capped
      const { today, cycle } = capped
      if (r.key && seen >= r.limits.maxPerKey) return { ok: false, code: 'REPEAT', today, cycle, seen, message: `these words in voice ${r.voice || '?'} have already been sent ${seen} times in ${r.limits.windowHours}h (limit ${r.limits.maxPerKey}) — a caller is re-rendering what it already has` }
      const id = rows.length + 1
      rows.push({ id, at: t, kind: 'call', provider: r.provider, voice: r.voice, chars: r.chars, key: r.key, job: r.job || null, status: 'reserved' })
      return { ok: true, id, today: today + r.chars, cycle: cycle + r.chars, seen: seen + 1 }
    },
    /** A job hold (cs #502·AK): the whole batch through the same caps, once. Mirrors tts_spend_job_reserve. */
    async jobReserve(r) {
      const t = now()
      if (!r.provider || !(r.chars > 0) || !r.course || !r.job || !/#\d+/.test(r.job)) return { ok: false, code: 'BAD_CALL', message: 'a job hold needs a provider, a course, a job "#NNN" and a positive chars' }
      if (trips.has('*')) return stopRefusal()
      if (trips.has(r.provider)) return tripRefusal(r.provider)
      if (r.rerecord || r.grantId != null) {
        const g = store.rerecordGrants.find(x => x.id === r.grantId)
        const roles = Array.isArray(r.roles) ? r.roles : []
        const covers = g && (!Array.isArray(g.roles) || !g.roles.length || (roles.length > 0 && roles.every(x => g.roles.includes(x))))
        const at = g ? Date.parse(g.at) : NaN, until = g ? Date.parse(g.until) : NaN
        if (!g || g.course_code !== r.course || g.revoked_at || !/^\s*tom\b/i.test(String(g.by || '')) || !String(g.why || '').trim() || !(until > t) || !(until <= at + 31 * 86400e3) || !covers) {
          return { ok: false, code: 'RERECORD_NOT_PERMITTED', message: `${r.course}: a re-record batch needs Tom's express permission (Tom 2026-10-11) — grant ${r.grantId == null ? '(none named)' : r.grantId} is missing, expired, revoked, not Tom's, or does not cover roles ${roles.join(',') || '(none named)'}. Do not retry or route around this` }
        }
        if (g.max_clips != null && (g.used || 0) >= g.max_clips) return { ok: false, code: 'RERECORD_NOT_PERMITTED', message: `${r.course}: Tom's permission #${g.id} is spent (${g.used} of ${g.max_clips} clips). Do not retry or route around this` }
      }
      if (r.limits && r.limits.exclusiveJob && holds.some(hd => holdLive(hd, t) && jobMatches(hd.job, r.limits.exclusiveJob))) {
        return { ok: false, code: 'JOB_HOLD_LIVE', message: `job ${r.limits.exclusiveJob} runs under Tom's signed raise and already has a live batch reservation; one batch at a time for a raised job — send the next batch when this one answers` }
      }
      const capped = capCheck(r, t, 0)
      if (!capped.ok) return capped
      const dayStart = Date.parse(dayKey(t) + 'T00:00:00Z')
      const expiresAt = Math.min(t + Math.max(60, Math.min(7200, r.ttlSeconds || 3600)) * 1000, dayStart + 86400e3)
      const id = holds.length + 1
      holds.push({ id, at: t, day: dayKey(t), provider: r.provider, course: r.course, job: r.job, roles: r.roles || null, grantId: r.grantId ?? null, reserved: r.chars, drawn: 0, draws: 0, expiresAt, heartbeatAt: t, releasedAt: null, limits: r.limits })
      return { ok: true, id, reserved: r.chars, expires_at: new Date(expiresAt).toISOString(), today: capped.today + r.chars, cycle: capped.cycle + r.chars }
    },
    /** One clip out of its hold. Mirrors tts_spend_job_draw (provider lock only in SQL; synchronous here). */
    async jobDraw(r) {
      const t = now()
      if (r.holdId == null || !r.provider || !(r.chars >= 0)) return { ok: false, code: 'BAD_CALL', message: 'a draw needs its hold, provider, a non-negative chars and the repeat limits' }
      if (trips.has('*')) return stopRefusal()
      if (trips.has(r.provider)) return tripRefusal(r.provider)
      const hd = holds[r.holdId - 1]
      if (!hd || hd.provider !== r.provider) return { ok: false, code: 'JOB_RESERVATION_GONE', message: `no ${r.provider} job reservation #${r.holdId} — refusing a clip with no reservation behind it` }
      if (!holdLive(hd, t)) return { ok: false, code: 'JOB_RESERVATION_EXPIRED', message: `job reservation #${r.holdId} (${hd.job}) is ${hd.releasedAt != null ? 'released' : hd.day !== dayKey(t) ? 'from an earlier UTC day' : hd.expiresAt <= t ? 'past its expiry' : 'stale (no draw or heartbeat in 5 minutes)'} — its remainder no longer counts, so nothing more may be drawn from it. Take a new reservation` }
      if (hd.drawn + r.chars > hd.reserved) return { ok: false, code: 'JOB_RESERVATION_EXCEEDED', drawn: hd.drawn, reserved: hd.reserved, message: `job ${hd.job} has drawn ${hd.drawn} of the ${hd.reserved} chars it reserved (#${r.holdId}); this clip (${r.chars}) would pass its reservation. Do not retry and do not split the job` }
      const seen = r.key ? rows.filter(x => x.key === r.key && x.kind === 'call' && x.at >= t - r.windowHours * 3600e3).length : 0
      if (r.key && seen >= r.maxPerKey) return { ok: false, code: 'REPEAT', seen, message: `these words in voice ${r.voice || '?'} have already been sent ${seen} times in ${r.windowHours}h (limit ${r.maxPerKey}) — a caller is re-rendering what it already has` }
      const id = rows.length + 1
      rows.push({ id, at: t, kind: 'call', provider: r.provider, voice: r.voice, chars: r.chars, key: r.key, job: hd.job, course: hd.course, status: 'reserved', note: `hold #${r.holdId}` })
      hd.drawn += r.chars; hd.draws += 1; hd.heartbeatAt = t
      const dayStart = Date.parse(dayKey(t) + 'T00:00:00Z')
      return { ok: true, id, today: sum(r.provider, dayStart) + held(r.provider, null, t), cycle: sum(r.provider, cycleStart(t, r.cycleStartDay || 1)) + held(r.provider, null, t), seen: seen + 1, drawn: hd.drawn, reserved: hd.reserved }
    },
    async jobRelease(holdId, note) {
      const hd = holds[holdId - 1]
      if (!hd) return { ok: false, code: 'JOB_RESERVATION_GONE' }
      if (hd.releasedAt == null) hd.releasedAt = now()
      if (note) hd.note = note
      return { ok: true, id: hd.id, reserved: hd.reserved, drawn: hd.drawn, draws: hd.draws, released: hd.reserved - hd.drawn }
    },
    async jobHeartbeat(holdId) {
      const hd = holds[holdId - 1]
      if (!hd || !holdLive(hd, now())) return false
      hd.heartbeatAt = now(); return true
    },
    async settle(id, status) { const row = rows[id - 1]; if (row && row.status === 'reserved') row.status = status },
    async trip(provider, code, message) { if (!trips.has(provider)) trips.set(provider, { code, message, at: new Date(now()).toISOString() }) },
    async jobToday(token) {
      const from = Date.parse(dayKey(now()) + 'T00:00:00Z')
      const byProvider = {}
      for (const r of rows) if (r.at >= from && jobMatches(r.job, token)) byProvider[r.provider] = (byProvider[r.provider] || 0) + r.chars
      for (const hd of holds) if (holdLive(hd, now()) && jobMatches(hd.job, token)) byProvider[hd.provider] = (byProvider[hd.provider] || 0) + Math.max(0, hd.reserved - hd.drawn)
      return byProvider
    },
    async keyJobCallsToday(key, token, sinceMs = 0) {
      const from = Math.max(sinceMs, Date.parse(dayKey(now()) + 'T00:00:00Z'))
      return rows.filter(r => r.at >= from && r.kind === 'call' && r.key === key && jobMatches(r.job, token)).length
    },
    async totals(provider, cycleStartDay) {
      const t = now()
      const h = held(provider, null, t)
      return { today: sum(provider, Date.parse(dayKey(t) + 'T00:00:00Z')) + h, cycle: sum(provider, cycleStart(t, cycleStartDay)) + h, held: h, tripped: trips.get(provider) || null }
    },
    /** Test helper: a row spent at a given time (the September seed, say). */
    seed(provider, chars, atMs) { rows.push({ id: rows.length + 1, at: atMs, kind: 'seed', provider, chars, status: 'seed' }) },
  }
  if (name) memoryStores.set(name, store)
  return store
}

/** The store a guard uses when none is injected. */
function defaultStore(mirrorPath, now) {
  if (process.env.VITEST) return memorySpendStore({ name: mirrorPath, now })
  if (process.env.TTS_SPEND_STORE === 'pg') return pgSpendStore()
  return supabaseSpendStore()
}

// ─── The guard ──────────────────────────────────────────────────────────────

function createSpendGuard(opts = {}) {
  const now = opts.now || (() => Date.now())
  const mirrorPath = opts.ledgerPath || defaultMirrorPath()
  const alertsPath = opts.alertsPath || mirrorPath.replace(/\.jsonl$/, '') + '.alerts.jsonl'
  const budgetPath = opts.budgetPath === undefined ? COMMITTED_BUDGET_PATH : opts.budgetPath
  const envOverride = opts.budgetOverridePath === undefined ? (process.env.TTS_SPEND_BUDGETS || null) : opts.budgetOverridePath
  const store = opts.store || defaultStore(mirrorPath, now)
  const notify = opts.notify || defaultNotify
  const usageReaders = opts.usageReaders || {}
  const isCommissioned = opts.isCommissioned || (process.env.VITEST ? async () => false : surfaceCommissionChecker({ now }))
  const log = opts.logger || console

  const alerted = new Set()        // alert keys already sent by this process
  let lastLimitsHash = null
  const usage = new Map()          // provider -> { checkedAt, ok, base, unverifiedChars }
  const jobSpend = new Map()       // job token -> { at, byProvider } (ledger read, topped up by this process's own reservations)

  async function jobSpentToday(token) {
    const c = jobSpend.get(token)
    if (c && c.day === dayKey(now()) && now() - c.at < JOB_SPEND_CACHE_MS) return c.byProvider
    let byProvider
    try { byProvider = await store.jobToday(token) } catch (e) {
      throw new TtsSpendGuardError('LEDGER', `cannot read job ${token}'s spend today from the ledger (${e.message}) — refusing to render unrecorded`, {})
    }
    jobSpend.set(token, { at: now(), day: dayKey(now()), byProvider })
    return byProvider
  }
  const sumChars = (byProvider) => Object.values(byProvider).reduce((n, v) => n + (Number(v) || 0), 0)

  function limitsNow() {
    const cfg = loadLimits({ budgetPath, envOverride, nowMs: now() })
    const h = sha(JSON.stringify({ p: cfg.providers, r: cfg.repeat, d: cfg.divergence, j: cfg.jobRaises, x: cfg.repeatExemptions.map(e => [e.job, [...e.texts], e.maxCallsPerText, e.since]), hd: cfg.hold && cfg.hold.combinedDailyCapChars, n: cfg.notes }))   // hold + notes in the hash: the combined cap dropping back when its raise expires is a limits change that must be logged (lane review #878)
    if (h !== lastLimitsHash) {
      // Every change in the limits in force, and every raise or ignored
      // loosening, is LOGGED — ONCE PER HOST per distinct change (limits + notes),
      // so a service restart does not re-raise the same raise (job #533: the
      // Cartesia 125% raise re-carded on every Popty auto-deploy restart).
      if (lastLimitsHash !== null || cfg.notes.length) {
        const said = cfg.notes.map(n => n.kind === 'ignored' ? `IGNORED ${n.label}.${n.field}=${n.value} (${n.why})` : n.kind === 'override' ? `override file ${n.value} signed by ${n.by} until ${n.until} (${n.why})` : `RAISED ${n.label}.${n.field}=${n.value} by ${n.by} until ${n.until} (${n.why})`).join('; ')
        const changeKey = sha(JSON.stringify({ h, n: cfg.notes }))
        alert(`limits:${changeKey}`, cfg.notes.some(n => n.kind === 'ignored') ? 'trip' : 'warn', `spend limits in force changed${lastLimitsHash ? '' : ' (at start)'} on ${os.hostname()} — ${said || 'back to the committed baseline'}`, { limitsHash: h, tellTom: false }, { oncePerHost: true })
      }
      // Keyed on the limit itself, so rewording a raise or restarting Popty says nothing new.
      for (const n of cfg.notes) {
        const why = raiseNeedsTom(n)
        if (why) alert(`raise:${n.label}.${n.field}=${n.value}:${String(n.until).slice(0, 7)}`, 'warn', `${n.label}.${n.field} raised to ${typeof n.value === 'number' ? n.value.toLocaleString() : n.value} by ${n.by} until ${n.until} — ${why}. ${n.why}`, {}, { oncePerHost: true })
      }
      lastLimitsHash = h
    }
    return cfg
  }

  function mirror(obj) {
    fs.mkdirSync(path.dirname(mirrorPath), { recursive: true })
    fs.appendFileSync(mirrorPath, JSON.stringify(obj) + '\n')
  }

  // Has ANY process on this host already said this key? (the alerts file is
  // per host). A service restart must not re-raise what was already said.
  function saidOnHost(key) {
    try { return fs.readFileSync(alertsPath, 'utf8').includes(`"key":${JSON.stringify(key)}`) } catch { return false }
  }

  function alert(key, level, message, detail = {}, { oncePerHost = false } = {}) {
    if (alerted.has(key)) return
    alerted.add(key)
    if (oncePerHost && saidOnHost(key)) return
    const entry = { at: new Date(now()).toISOString(), level, message, ...detail, key, pid: process.pid }
    try { fs.mkdirSync(path.dirname(alertsPath), { recursive: true }); fs.appendFileSync(alertsPath, JSON.stringify(entry) + '\n') } catch { /* the log line below still says it */ }
    ;(level === 'trip' ? log.error : log.warn).call(log, `[TtsSpendGuard] ${message}`)
    try { Promise.resolve(notify(entry)).catch(() => {}) } catch { /* never block a render on an alert */ }
  }

  /**
   * A pool stop holds until the cycle resets, so every further call from the
   * same caller is refused for the same reason. Specimen (job #516): an editor
   * saving cat_for_eng phrases in the Popty script editor asked phase8 for one
   * 17-20 char known clip per save; each save past the stop, and each phase8
   * restart, posted a fresh needs-you card. Now the human is told ONCE per
   * caller (job, else course) per provider per cycle on this host; every later
   * refusal still throws, and is still in the log and the mirror.
   */
  function tripAlertKey(code, provider, detail) {
    // Tom's stop (job #676): Tom imposed it, so he is told at most once per host
    // per day — never a card per refused clip, provider or short-lived script.
    // Tom's total cap (job #692): once per host per day, whoever hits it and however often.
    if (code === DAILY_TOTAL_CAP) return { key: `trip:${DAILY_TOTAL_CAP}:${dayKey(now())}`, cycle: false, once: true }
    if (code === STOPPED_BY_TOM) return { key: `trip:${STOPPED_BY_TOM}:${dayKey(now())}`, cycle: false, once: true }
    if (CYCLE_STOPS.has(code)) {
      const caller = detail?.job || detail?.course || 'unnamed caller'
      return { key: `trip:${code}:${provider}:cycle-${new Date(cycleStart(now(), providerCycleDay(provider))).toISOString().slice(0, 10)}:${caller}`, caller, cycle: true }
    }
    return { key: `trip:${code}:${provider}:${dayKey(now())}:${detail?.key || ''}`, cycle: false }
  }

  function refuse(code, provider, message, detail) {
    const t = tripAlertKey(code, provider, detail)
    const said = t.cycle ? `${provider}: ${message} Caller: ${t.caller}. Said once for this caller this cycle; its further refusals are logged, not raised.` : `${provider}: ${message}`
    alert(t.key, 'trip', said, { provider, code, ...detail, tellTom: LIMIT_PASSED.has(code) }, { oncePerHost: t.cycle || !!t.once })
    throw new TtsSpendGuardError(code, message, { provider, ...detail })
  }

  function providerCycleDay(provider) {
    try { return providerLimits(limitsNow(), provider).cycleStartDay || 1 } catch { return 1 }
  }

  function providerLimits(cfg, provider) {
    const b = cfg.providers[provider] || UNKNOWN_PROVIDER_BUDGET
    return { ...b, cycleCapChars: b.overageAllowed ? NO_CYCLE_STOP_CHARS : Math.floor(b.stopAtShareOfPool * b.monthlyPoolChars), maxPerKey: cfg.repeat.maxPerKey, windowHours: cfg.repeat.windowHours }
  }

  async function ledgerTotals(provider, b) {
    try { return await store.totals(provider, b.cycleStartDay) } catch (e) {
      throw new TtsSpendGuardError('LEDGER', `cannot read the spend ledger (${e.message}) — refusing to render unrecorded`, { provider })
    }
  }

  /**
   * PROVIDER RECONCILIATION. No reader for the provider: a known limit, said
   * once per host, the ledger stands alone. A reader that FAILS (or answers nonsense): this
   * process may reserve at most unverifiedAllowanceChars until it reads again,
   * then refuses — fail closed for runs, open for a tiny call.
   */
  async function checkProvider(provider, cfg, b, chars, who = {}) {
    const reader = usageReaders[provider]
    if (!reader) {
      const key = `usage-known-limit:${provider}`
      if (alerted.has(key)) return
      let saidBefore = false
      try { saidBefore = fs.readFileSync(alertsPath, 'utf8').includes(`"key":"${key}"`) } catch { /* no log yet */ }
      if (saidBefore) { alerted.add(key); return }
      alert(key, 'warn', `${provider}: ${KNOWN_USAGE_LIMITS[provider] || NO_READER_LIMIT}`, { provider, tellTom: false })
      return
    }
    const st = usage.get(provider) || { checkedAt: 0, ok: false, base: null, unverifiedChars: 0, everRead: false }
    usage.set(provider, st)
    const every = (st.ok ? cfg.divergence.checkEveryMinutes : cfg.divergence.retryUnreadableMinutes) * 60e3
    if (now() - st.checkedAt >= every) {
      st.checkedAt = now()
      let u = null; let err = null
      try { u = await reader() } catch (e) { err = e }
      if (!err && (!u || typeof u.usedChars !== 'number' || !Number.isFinite(u.usedChars))) err = new Error(`reader answered ${JSON.stringify(u)}`)
      if (err) {
        st.ok = false
        alert(`usage-unreadable:${provider}:${dayKey(now())}`, 'trip', `${provider}: provider usage could not be read (${err.message}) — calls continue only up to ${cfg.divergence.unverifiedAllowanceChars.toLocaleString()} chars per process until it can be read`, { provider, tellTom: false })
      } else {
        st.ok = true; st.unverifiedChars = 0
        const t = await ledgerTotals(provider, b)
        const pool = u.limitChars || b.monthlyPoolChars
        if (!b.overageAllowed && u.usedChars >= b.stopAtShareOfPool * pool) {
          const msg = `the provider itself reports ${u.usedChars.toLocaleString()} of ${pool.toLocaleString()} characters used — past the ${Math.round(b.stopAtShareOfPool * 100)}% stop`
          await store.trip(provider, 'PROVIDER_POOL', msg).catch(() => {})
          refuse('PROVIDER_POOL', provider, msg, { usedChars: u.usedChars, pool, course: who.course, job: who.job })
        }
        // The ledger side is what was actually SENT this cycle: tts_spend_totals.cycle also counts live job holds'
        // undrawn remainder (cs #502·AK), which the provider has not billed. Fable review #756·AK fix 2: a baseline taken
        // while a hold was live fell by the remainder when the hold ended (a false PROVIDER_DIVERGENCE once R > ~16k),
        // and a live hold masked real outside-the-door spend. `held` is absent (0) before the job-holds migration.
        const sent = Math.max(0, (Number(t.cycle) || 0) - (Number(t.held) || 0))
        st.calib = providerCalibratedCycleCap(b, u, t)
        if (!st.base) st.base = { used: u.usedChars, ledger: sent }
        else {
          const providerDelta = u.usedChars - st.base.used
          const ledgerDelta = sent - st.base.ledger
          if (providerDelta > cfg.divergence.factor * ledgerDelta + cfg.divergence.slackChars) {
            const msg = `provider billed ${providerDelta.toLocaleString()} chars since this process's baseline but the ledger recorded ${ledgerDelta.toLocaleString()} — something is spending outside the door`
            await store.trip(provider, 'PROVIDER_DIVERGENCE', msg).catch(() => {})
            refuse('PROVIDER_DIVERGENCE', provider, msg, { providerDelta, ledgerDelta })
          }
        }
      }
    }
    if (!st.ok) st.calib = null
    if (!st.ok) {
      if (st.unverifiedChars + chars > cfg.divergence.unverifiedAllowanceChars) {
        refuse('USAGE_UNREADABLE', provider, `${provider}'s own usage cannot be read, and this process has already sent ${st.unverifiedChars.toLocaleString()} unverified chars (allowance ${cfg.divergence.unverifiedAllowanceChars.toLocaleString()}) — refusing a run it cannot reconcile`, { unverifiedChars: st.unverifiedChars })
      }
      st.unverifiedChars += chars
    }
  }

  /**
   * Call immediately before a paid provider call. Throws TtsSpendGuardError to
   * refuse; otherwise returns the reservation (pass it to afterProviderCall).
   * ctx: { provider, voiceId, text, courseCode, job, language, attempt, ticket }
   * ticket: from clip-library.lookupForRender — required (job #677).
   */
  async function beforeProviderCall(ctx) {
    const provider = String(ctx.provider || 'unknown')
    const text = String(ctx.text || '')
    const chars = text.length
    const cfg = limitsNow()
    const b = providerLimits(cfg, provider)

    if (b.retired) refuse('RETIRED', provider, b.retired, { course: ctx.courseCode || null, job: ctx.job || process.env.TTS_SPEND_JOB || null })

    // LIBRARY FIRST (job #677, Tom 2026-09-28 23:41Z: "I spent an evening building
    // a proper clips library and … the code is not using it"). No provider is paid
    // unless the clip library was asked for these words in this voice and had
    // nothing: ctx.ticket is issued only by clip-library.lookupForRender on a miss
    // (services/shared/door-ticket.cjs). NO_DOOR = no lookup (a bypass);
    // IN_LIBRARY = the lookup saw this clip in this voice (a duplicate). Both are
    // checked before any budget or ledger work, and neither is ever re-rolled.
    {
      const problem = ticketProblem(ctx.ticket, { voiceId: ctx.voiceId, text })   // freshness is wall-clock time, not the guard's budget clock
      if (problem) {
        const caller = ctx.job || process.env.TTS_SPEND_JOB || ctx.courseCode || 'unnamed caller'
        refuse(problem.code, provider, problem.message, { course: ctx.courseCode || null, job: ctx.job || process.env.TTS_SPEND_JOB || null, key: `${problem.code}:${caller}` })
      }
    }

    // AN AGREED BATCH (cs #502·AK): inside Popty's batch route the clip draws from the batch's hold. The caps, the
    // commission check and the job raise were met ONCE when the hold was taken; the hold's provider lock, its
    // remainder and the repeat cap are met here per clip. A clip on another provider (a fallback) takes the per-call
    // path below, exactly as today.
    const hold = chain.jobHold()
    if (hold && hold.provider === provider) return drawFromHold(hold, ctx, { provider, text, chars, cfg, b })

    await checkProvider(provider, cfg, b, chars, { course: ctx.courseCode || null, job: ctx.job || process.env.TTS_SPEND_JOB || null })

    // Job-scoped raises (see loadLimits). The raised job spends from its own
    // allowance; everyone else's caps are lifted by exactly what it has spent.
    const jobText = ctx.job || process.env.TTS_SPEND_JOB || null
    const raisedJob = cfg.jobRaises.find(r => jobMatches(jobText, r.job)) || null
    let dailyCap = null
    let combinedCap = cfg.hold && cfg.hold.combinedDailyCapChars ? cfg.hold.combinedDailyCapChars : null
    if (raisedJob) {
      const spent = sumChars(await jobSpentToday(raisedJob.job))
      if (spent + chars > raisedJob.extraDailyChars) {
        refuse('DAILY_CAP', provider, `job ${raisedJob.job} has spent ${spent} chars today under Tom's signed raise; this call (${chars}) would pass its allowance of ${raisedJob.extraDailyChars} (raise by ${raisedJob.by}, until ${raisedJob.until})`, { course: ctx.courseCode || null, job: jobText })
      }
      dailyCap = Number.MAX_SAFE_INTEGER
      combinedCap = null
    } else if (cfg.jobRaises.length) {
      let extraHere = 0; let extraAll = 0
      for (const r of cfg.jobRaises) { const s = await jobSpentToday(r.job); extraHere += Number(s[provider]) || 0; extraAll += sumChars(s) }
      dailyCap = b.dailyCapChars + extraHere
      if (combinedCap) combinedCap += extraAll
    }

    // Resolved BEFORE the combined cap: a live commissioned job skips that soft cap (Tom's ruling
    // r-2026-10-04-the-tts-spend-guard-exists); the 1M ceiling and the repeat stop still apply in reserve().
    let commissionedJob = false
    if (!raisedJob) {
      try { commissionedJob = await isCommissioned(jobText) } catch { commissionedJob = false }
    }

    if (combinedCap && !commissionedJob) {
      const cap = combinedCap
      let combined = 0
      for (const p of Object.keys(cfg.providers)) combined += Number((await ledgerTotals(p, providerLimits(cfg, p))).today) || 0
      if (combined + chars > cap) {
        refuse('DAILY_CAP', provider, `today's spend across all TTS providers is ${combined} chars; this call (${chars}) would pass the combined daily cap of ${cap}. HELD: ${cfg.hold.message}`, { today: combined, course: ctx.courseCode || null, job: ctx.job || process.env.TTS_SPEND_JOB || null })
      }
    }

    const key = repeatKey(provider, ctx.voiceId, text, ctx.speed, ctx.model)
    const base = {
      at: new Date(now()).toISOString(), provider, voice: ctx.voiceId || null, chars,
      course: ctx.courseCode || null, job: ctx.job || process.env.TTS_SPEND_JOB || null,
      language: ctx.language || null, text_hash: textHash(text), key, attempt: ctx.attempt || 1, pid: process.pid,
    }
    // WRITE-AHEAD: the host's own record of the attempt exists before the
    // reservation is asked for. Unwritable = refuse.
    try { mirror({ kind: 'intent', ...base }) } catch (e) {
      throw new TtsSpendGuardError('LEDGER', `cannot write the spend mirror ${mirrorPath} (${e.message}) — refusing to render unrecorded`)
    }

    // A Tom-signed repeat exemption for THIS job and THESE words lifts only the repeat
    // cap for this one key, and only up to its own once-each count of the job's calls.
    let reserveLimits = b
    const exempt = cfg.repeatExemptions.find(e => jobMatches(jobText, e.job) && e.texts.has(repeatTextKey(text)))
    if (exempt) {
      let used
      try { used = await store.keyJobCallsToday(key, exempt.job, exempt.since) } catch (e) {
        try { mirror({ kind: 'refused', code: 'LEDGER', ...base }) } catch {}
        refuse('LEDGER', provider, `cannot read job ${exempt.job}'s calls on these words from the ledger (${e.message}) — refusing to render unrecorded`, {})
      }
      if (used >= exempt.maxCallsPerText) {
        try { mirror({ kind: 'refused', code: 'REPEAT', ...base }) } catch {}
        refuse('REPEAT', provider, `job ${exempt.job} has already used its ${exempt.maxCallsPerText} exempt call(s) on these words in voice ${ctx.voiceId || '?'} today (Tom's exemption, until ${exempt.until}) — do not retry; a human listens first`, { key, course: base.course, job: base.job })
      }
      reserveLimits = { ...b, maxPerKey: 1_000_000 }
    }

    // A live commissioned job (see COMMISSIONED_REPEAT_MAX): soft caps and the low repeat limit lift; ceiling and loop stop stay.
    if (!exempt && !raisedJob) {
      if (commissionedJob) {
        reserveLimits = { ...b, maxPerKey: COMMISSIONED_REPEAT_MAX, commissioned: true }
        dailyCap = Number.MAX_SAFE_INTEGER
      }
    }

    // The pool stop is decided against the PROVIDER's own count when it was read (cs #773·AX), never the raw ledger.
    const calib = (usage.get(provider) || {}).calib
    if (calib && !reserveLimits.overageAllowed) reserveLimits = { ...reserveLimits, cycleCapChars: calib.cycleCapChars }

    let res
    try {
      res = await store.reserve({ provider, voice: base.voice, chars, key, textHash: base.text_hash, course: base.course, job: base.job, language: base.language, attempt: base.attempt, limits: reserveLimits, dailyCap })
    } catch (e) {
      try { mirror({ kind: 'refused', code: 'LEDGER', ...base }) } catch {}
      refuse('LEDGER', provider, `the shared spend ledger is unreachable (${e.message}) — refusing to render unrecorded`, {})
    }
    if (!res || typeof res.ok !== 'boolean') {
      refuse('LEDGER', provider, `the shared spend ledger answered ${JSON.stringify(res)} — refusing to render on an answer it cannot read`, {})
    }
    if (!res.ok) {
      try { mirror({ kind: 'refused', code: res.code, ...base }) } catch {}
      const hint = res.code === 'POOL_SHARE' ? ` The stop is ${Math.round(b.stopAtShareOfPool * 100)}% of a ${b.monthlyPoolChars.toLocaleString()}-char pool; a raise needs by, why and until (at most ${RAISE_MAX_DAYS} days) in ops/tts-spend-budgets.json.`
        : res.code === 'DAILY_CAP' ? (cfg.hold ? ` HELD: ${cfg.hold.message}` : ' Raise dailyCapChars only through a signed raise in ops/tts-spend-budgets.json.') : ''
      refuse(res.code || 'REFUSED', provider, `${res.message || 'refused by the ledger'}.${hint}`, { key: res.code === 'REPEAT' ? key : undefined, today: res.today, cycle: res.cycle, seen: res.seen, course: base.course, job: base.job, chars: res.code === 'DAILY_TOTAL_CAP' ? chars : undefined, voice: res.code === 'DAILY_TOTAL_CAP' ? base.voice : undefined, total: res.total, cap: res.cap })
    }
    const entry = { kind: 'call', id: res.id, ...base }
    if (raisedJob) { const c = jobSpend.get(raisedJob.job); if (c) c.byProvider[provider] = (Number(c.byProvider[provider]) || 0) + chars }
    try { mirror(entry) } catch { /* the reservation is in the DB; the intent line is on disk */ }

    crossingAlerts(provider, b, res)
    return entry
  }

  // Alerts on crossing lines: once per HOST per line per day/cycle (job #695) — a
  // service restart must not re-raise a crossing already said (95% Cartesia repeated per restart).
  function crossingAlerts(provider, b, res) {
    const today = Number(res.today) || 0; const cycle = Number(res.cycle) || 0
    if (today >= b.alertDailyChars) {
      alert(`daily:${provider}:${dayKey(now())}`, 'warn', dailyLineMessage(provider, today, b), { provider, tellTom: false }, { oncePerHost: true })
    }
    for (const s of POOL_ALERT_SHARES) {
      if (cycle >= s * b.monthlyPoolChars) alert(`pool:${provider}:${s}:${cycleStart(now(), b.cycleStartDay)}`, 'warn', `${provider} has used ${Math.round(100 * cycle / b.monthlyPoolChars)}% of its ${b.monthlyPoolChars.toLocaleString()}-char pool this cycle (line ${s * 100}%)`, { provider, tellTom: false }, { oncePerHost: true })
    }
    if (b.overageAllowed && cycle > b.monthlyPoolChars) {
      alert(`overage:${provider}:${cycleStart(now(), b.cycleStartDay)}`, 'warn', `${provider} has passed its ${b.monthlyPoolChars.toLocaleString()}-char allowance this cycle (${cycle.toLocaleString()} used since the ${b.cycleStartDay}th): overage billing has begun. No stop — this is a notice`, { provider, code: POOL_OVERAGE }, { oncePerHost: true })
    }
  }

  /**
   * RESERVE AN AGREED BATCH ONCE (cs #502·AK, Tom 2026-11-22, r-2026-11-22-once-an-audio-job-is-agreed: "The size of
   * the job is a fixed thing"). Popty's batch route calls this before its first clip. It applies every limit
   * beforeProviderCall applies to a single call (retired provider, provider usage, a signed job raise, the held
   * combined cap, the commission check, and in the ledger Tom's stop, trips, the hard ceiling, the approved and
   * automatic total cap, the provider daily cap and the cycle stop), to the batch's whole size. A re-record batch
   * needs no grant (Tom 2026-12-09, job #102). Refusals throw TtsSpendGuardError with the same codes as a single call.
   * ctx: { provider, courseCode, job, roles, grantId, rerecord, chars, ttlSeconds }
   * Returns the hold to run clips under (chain.withJobHold); pass it to releaseJob when the batch ends.
   */
  async function reserveJob(ctx) {
    const provider = String(ctx.provider || 'unknown')
    const chars = Math.ceil(Number(ctx.chars))
    const course = ctx.courseCode ? String(ctx.courseCode) : null
    const job = ctx.job ? String(ctx.job) : null
    const who = { course, job }
    if (!course || !job || !/#\d+/.test(job) || !(chars > 0)) throw new TtsSpendGuardError('BAD_CALL', 'a job hold names its course, its job ("#913") and a positive size in characters', who)
    if (typeof store.jobReserve !== 'function') refuse('LEDGER', provider, `the ${store.kind} spend store has no job holds — refusing to reserve a batch it cannot account for`, who)
    const cfg = limitsNow()
    const b = providerLimits(cfg, provider)
    if (b.retired) refuse('RETIRED', provider, b.retired, who)
    await checkProvider(provider, cfg, b, chars, who)

    const raisedJob = cfg.jobRaises.find(r => jobMatches(job, r.job)) || null
    let dailyCap = null
    let combinedCap = cfg.hold && cfg.hold.combinedDailyCapChars ? cfg.hold.combinedDailyCapChars : null
    if (raisedJob) {
      const spent = sumChars(await jobSpentToday(raisedJob.job))
      if (spent + chars > raisedJob.extraDailyChars) {
        refuse('DAILY_CAP', provider, `job ${raisedJob.job} has spent ${spent} chars today under Tom's signed raise; this batch (${chars}) would pass its allowance of ${raisedJob.extraDailyChars} (raise by ${raisedJob.by}, until ${raisedJob.until})`, who)
      }
      dailyCap = Number.MAX_SAFE_INTEGER
      combinedCap = null
    } else if (cfg.jobRaises.length) {
      let extraHere = 0; let extraAll = 0
      for (const r of cfg.jobRaises) { const sp = await jobSpentToday(r.job); extraHere += Number(sp[provider]) || 0; extraAll += sumChars(sp) }
      dailyCap = b.dailyCapChars + extraHere
      if (combinedCap) combinedCap += extraAll
    }
    let commissionedJob = false
    if (!raisedJob) { try { commissionedJob = await isCommissioned(job) } catch { commissionedJob = false } }
    if (combinedCap && !commissionedJob) {
      let combined = 0
      for (const p of Object.keys(cfg.providers)) combined += Number((await ledgerTotals(p, providerLimits(cfg, p))).today) || 0
      if (combined + chars > combinedCap) refuse('DAILY_CAP', provider, `today's spend across all TTS providers is ${combined} chars; this batch (${chars}) would pass the combined daily cap of ${combinedCap}. HELD: ${cfg.hold.message}`, { today: combined, ...who })
    }
    let holdLimits = b
    // One live hold at a time for a raised job (Fable review #756·AK fix 6), refused atomically by the store (JOB_HOLD_LIVE).
    if (raisedJob) holdLimits = { ...b, exclusiveJob: raisedJob.job }
    if (!raisedJob && commissionedJob) { holdLimits = { ...b, maxPerKey: COMMISSIONED_REPEAT_MAX, commissioned: true }; dailyCap = Number.MAX_SAFE_INTEGER }

    const base = { at: new Date(now()).toISOString(), provider, chars, course, job, roles: ctx.roles || null, grant: ctx.grantId ?? null, pid: process.pid }
    try { mirror({ kind: 'hold-intent', ...base }) } catch (e) {
      throw new TtsSpendGuardError('LEDGER', `cannot write the spend mirror ${mirrorPath} (${e.message}) — refusing to render unrecorded`)
    }
    const ttlSeconds = Math.max(60, Math.min(JOB_HOLD_MAX_TTL_SECONDS, Number(ctx.ttlSeconds) || 3600))
    let res
    try {
      // No re-record grant (Tom 2026-12-09, job #102): a re-record batch reserves like any other, so the ledger's grant check never fires.
      res = await store.jobReserve({ provider, course, job, roles: ctx.roles || null, grantId: null, rerecord: false, chars, ttlSeconds, limits: holdLimits, dailyCap })
    } catch (e) {
      try { mirror({ kind: 'hold-refused', code: 'LEDGER', ...base }) } catch {}
      refuse('LEDGER', provider, `the shared spend ledger is unreachable (${e.message}) — refusing to reserve a batch unrecorded`, who)
    }
    if (!res || typeof res.ok !== 'boolean') refuse('LEDGER', provider, `the shared spend ledger answered ${JSON.stringify(res)} — refusing to render on an answer it cannot read`, who)
    if (!res.ok) {
      try { mirror({ kind: 'hold-refused', code: res.code, ...base }) } catch {}
      const hint = res.code === 'DAILY_CAP' && cfg.hold ? ` HELD: ${cfg.hold.message}` : ''
      refuse(res.code || 'REFUSED', provider, `${res.message || 'refused by the ledger'}.${hint}`, { today: res.today, cycle: res.cycle, total: res.total, cap: res.cap, chars: res.code === 'DAILY_TOTAL_CAP' ? chars : undefined, ...who })
    }
    const hold = Object.freeze({ id: res.id, provider, course, job, reserved: chars, repeatMax: holdLimits.maxPerKey, expiresAt: res.expires_at || null, raisedJob: raisedJob ? raisedJob.job : null })
    if (raisedJob) { const c = jobSpend.get(raisedJob.job); if (c) c.byProvider[provider] = (Number(c.byProvider[provider]) || 0) + chars }
    try { mirror({ kind: 'hold', id: res.id, ...base, expiresAt: hold.expiresAt }) } catch { /* the hold is in the DB; the intent line is on disk */ }
    crossingAlerts(provider, b, res)
    return hold
  }

  /** One clip's chars out of its batch's hold (from beforeProviderCall). Throws TtsSpendGuardError to refuse. */
  async function drawFromHold(hold, ctx, { provider, text, chars, cfg, b }) {
    await checkProvider(provider, cfg, b, 0, { course: hold.course, job: hold.job })   // the chars were charged when the hold was taken
    const key = repeatKey(provider, ctx.voiceId, text, ctx.speed, ctx.model)
    const base = {
      at: new Date(now()).toISOString(), provider, voice: ctx.voiceId || null, chars,
      course: hold.course, job: hold.job, hold: hold.id,
      language: ctx.language || null, text_hash: textHash(text), key, attempt: ctx.attempt || 1, pid: process.pid,
    }
    try { mirror({ kind: 'intent', ...base }) } catch (e) {
      throw new TtsSpendGuardError('LEDGER', `cannot write the spend mirror ${mirrorPath} (${e.message}) — refusing to render unrecorded`)
    }
    // A Tom-signed repeat exemption for this job and these words lifts only this key's repeat cap, up to its once-each count.
    let maxPerKey = hold.repeatMax
    const exempt = cfg.repeatExemptions.find(e => jobMatches(hold.job, e.job) && e.texts.has(repeatTextKey(text)))
    if (exempt) {
      let used
      try { used = await store.keyJobCallsToday(key, exempt.job, exempt.since) } catch (e) {
        try { mirror({ kind: 'refused', code: 'LEDGER', ...base }) } catch {}
        refuse('LEDGER', provider, `cannot read job ${exempt.job}'s calls on these words from the ledger (${e.message}) — refusing to render unrecorded`, {})
      }
      if (used >= exempt.maxCallsPerText) {
        try { mirror({ kind: 'refused', code: 'REPEAT', ...base }) } catch {}
        refuse('REPEAT', provider, `job ${exempt.job} has already used its ${exempt.maxCallsPerText} exempt call(s) on these words in voice ${ctx.voiceId || '?'} today (Tom's exemption, until ${exempt.until}) — do not retry; a human listens first`, { key, course: base.course, job: base.job })
      }
      maxPerKey = 1_000_000
    }
    let res
    try {
      res = await store.jobDraw({ holdId: hold.id, provider, voice: base.voice, chars, key, textHash: base.text_hash, language: base.language, attempt: base.attempt, cycleStartDay: b.cycleStartDay, maxPerKey, windowHours: b.windowHours })
    } catch (e) {
      try { mirror({ kind: 'refused', code: 'LEDGER', ...base }) } catch {}
      refuse('LEDGER', provider, `the shared spend ledger is unreachable (${e.message}) — refusing to render unrecorded`, {})
    }
    if (!res || typeof res.ok !== 'boolean') refuse('LEDGER', provider, `the shared spend ledger answered ${JSON.stringify(res)} — refusing to render on an answer it cannot read`, {})
    if (!res.ok) {
      try { mirror({ kind: 'refused', code: res.code, ...base }) } catch {}
      refuse(res.code || 'REFUSED', provider, `${res.message || 'refused by the ledger'}.`, { key: res.code === 'REPEAT' ? key : undefined, seen: res.seen, drawn: res.drawn, reserved: res.reserved, course: base.course, job: base.job })
    }
    const entry = { kind: 'call', id: res.id, ...base }
    try { mirror(entry) } catch { /* the draw is in the DB; the intent line is on disk */ }
    crossingAlerts(provider, b, res)
    return entry
  }

  /** End a batch: its undrawn remainder stops counting. Never throws — an unreleased hold dies on its own (JOB_HOLD_STALE_MS). */
  async function releaseJob(hold, note) {
    if (!hold || hold.id == null) return null
    try {
      const out = await store.jobRelease(hold.id, note || null)
      try { mirror({ kind: 'hold-release', id: hold.id, at: new Date(now()).toISOString(), ...(out || {}) }) } catch {}
      return out
    } catch (e) {
      log.warn(`[TtsSpendGuard] job reservation #${hold.id} (${hold.job}) not released (${e.message}) — it stops counting by itself within ${JOB_HOLD_STALE_MS / 60000} minutes`)
      return null
    }
  }
  /** Keep a hold live while its clips render. false = the hold is dead (released, expired or stale): stop drawing. */
  async function heartbeatJob(hold) {
    if (!hold || hold.id == null) return false
    try { return (await store.jobHeartbeat(hold.id)) === true } catch { return false }
  }

  /** After the call: sent or failed. Best effort, never throws — the chars stay counted either way. */
  function afterProviderCall(entry, { ok, error } = {}) {
    if (!entry || entry.id == null) return
    Promise.resolve().then(() => store.settle(entry.id, ok ? 'sent' : 'failed', error ? String(error.message || error).slice(0, 200) : null)).catch(() => {})
  }

  /** Read-only snapshot for a status route or a driver. */
  async function snapshot(provider) {
    const cfg = limitsNow(); const b = providerLimits(cfg, provider)
    const t = await ledgerTotals(provider, b)
    return { provider, todayChars: Number(t.today) || 0, cycleChars: Number(t.cycle) || 0, pool: b.monthlyPoolChars, dailyCap: b.dailyCapChars, stopShare: b.stopAtShareOfPool, tripped: t.tripped || null }
  }

  return { beforeProviderCall, afterProviderCall, reserveJob, releaseJob, heartbeatJob, snapshot, ledgerPath: mirrorPath, alertsPath, store }
}

// ─── Human alert: one line into the command surface's needs-you ────────────

/** The daily-line alert's words: spend for a paid provider; allowance (with its tokens) for a free one (job #525). Pure. */
function dailyLineMessage(provider, today, b) {
  const a = ALLOWANCE_PROVIDERS[provider]
  if (!a) return `${provider} spend today has reached ${today.toLocaleString()} chars (alert line ${b.alertDailyChars.toLocaleString()}, cap ${b.dailyCapChars.toLocaleString()})`
  return `${a.label} free allowance used today: ${today.toLocaleString()} chars ≈ ${(today * a.tokensPerChar).toLocaleString()} ${a.label} tokens (fair-use alert line ${b.alertDailyChars.toLocaleString()} chars, guard stops at ${b.dailyCapChars.toLocaleString()}). Allowance, not spend — nothing is billed`
}

/**
 * Where an alert goes (job #525). Pure. A free-allowance provider's alerts go to its owner's room as a surface notice
 * (toPerson) and are labelled ALLOWANCE / FAIR-USE GUARD; anything marked
 * tellTom: false stays in the log; the rest keeps the needs-you card (Tom's board).
 */
function noticeRoute(entry, host = os.hostname()) {
  const a = entry && ALLOWANCE_PROVIDERS[entry.provider]
  if (a) {
    return { kind: 'person', toPerson: a.owner, relay: a.relay,
      text: `${a.label} ${entry.level === 'trip' ? 'FAIR-USE GUARD STOPPED' : 'ALLOWANCE NOTICE'} on ${host}: ${entry.message}` }
  }
  if (entry && entry.tellTom === false) return { kind: 'log' }   // already in the alerts file and the log (cs #559)
  return { kind: 'needs-you', text: `TTS SPEND ${entry.level === 'trip' ? 'GUARD TRIPPED' : 'ALERT'} on ${host}: ${entry.message}` }
}

/**
 * POST the alert to the surface (loopback identity). Fire-and-forget,
 * 5s timeout. TTS_SPEND_ALERTS=0 turns the POST off (the log and the alerts
 * file still carry it).
 */
async function defaultNotify(entry) {
  if (process.env.TTS_SPEND_ALERTS === '0' || process.env.VITEST) return
  const surface = process.env.CS_SURFACE || 'http://localhost:4317'
  const route = noticeRoute(entry)
  if (route.kind === 'log') return
  if (route.kind === 'person') return tellPerson(surface, route)
  const text = route.text
  const headers = { 'Content-Type': 'application/json', Origin: surface }
  if (process.env.CS_COOKIE) headers.Cookie = `cs_user=${process.env.CS_COOKIE}`
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000)
  try { await fetch(`${surface}/api/needs-you`, { method: 'POST', headers, body: JSON.stringify({ text }), signal: ctl.signal }) } finally { clearTimeout(t) }
  if (entry.code === DAILY_TOTAL_CAP) await askWatsonForApproval(entry, surface, os.hostname()).catch(() => {})
  if (entry.code === POOL_OVERAGE) await tellWatson(surface, `Cartesia overage has begun: ${entry.message} (host ${os.hostname()}).`).catch(() => {})
}

/**
 * The approval route for the daily total cap (job #844): one plain line into
 * Tom's 令 Watson room asking for approval — chars requested and what for. Only
 * Tom grants it (TOM_SAID_RAISE=yes node tools/tts-cap.cjs raise ...). Identity
 * is the cron fleet's, as ops/staging-drop-notifier.js does; the alert is
 * already once per host per day, so this is too. Fail-soft: never blocks a render.
 */
async function tellWatson(surface, text) {
  let headers = { 'Content-Type': 'application/json' }
  headers = { ...headers, ...require('./surface-identity.cjs').identityHeaders(surface) }
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000)
  try {
    const rooms = await (await fetch(`${surface}/api/rooms`, { headers, signal: ctl.signal })).json()
    const jobId = (rooms.rooms || []).find(r => r.key === 'watson')?.convId
    if (!jobId) return
    await fetch(`${surface}/api/surface-notice`, { method: 'POST', headers, body: JSON.stringify({ jobId, text, relay: 'tts-cap-approval' }), signal: ctl.signal })
  } finally { clearTimeout(t) }
}

/** A notice into one person's own Watson room (surface toPerson), with the cron fleet's identity. Fail-soft (job #525). */
async function tellPerson(surface, { toPerson, relay, text }) {
  let headers = { 'Content-Type': 'application/json' }
  headers = { ...headers, ...require('./surface-identity.cjs').identityHeaders(surface) }
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000)
  try { await fetch(`${surface}/api/surface-notice`, { method: 'POST', headers, body: JSON.stringify({ toPerson, text, relay }), signal: ctl.signal }) } finally { clearTimeout(t) }
}

async function askWatsonForApproval(entry, surface, host) {
  const forWhat = [entry.course && `course ${entry.course}`, entry.job && `job ${entry.job}`, entry.provider && `provider ${entry.provider}`].filter(Boolean).join(', ') || 'an unnamed caller'
  const text = `Audio approval needed for Tom: the ${Number(entry.cap || TOTAL_DAILY_CAP_CHARS).toLocaleString()}-char daily audio cap is reached (${Number(entry.total || 0).toLocaleString()} spent today, UTC). Requested: ${entry.chars != null ? entry.chars : '?'} more chars, for ${forWhat} (host ${host}). Only Tom can grant it: TOM_SAID_RAISE=yes node tools/tts-cap.cjs raise <capChars> <days> "<why>".`
  await tellWatson(surface, text)
}

// ─── Provider usage readers ─────────────────────────────────────────────────

/**
 * Readers return { usedChars, limitChars } for the current billing cycle.
 * ElevenLabs: GET /v1/user/subscription (character_count / character_limit).
 * Cartesia: GET /usage/credits (public API reference, read 2026-09-27, job
 * #430) — credit usage between start_ts and end_ts, ~1 credit per TTS
 * character; it needs an ADMIN key (sk_car_admin_…, play.cartesia.ai/keys/admin)
 * in CARTESIA_ADMIN_API_KEY. No such key is in this estate's .env today, so the
 * Cartesia reader is off until one is made.
 *
 * TESTED with the NORMAL key (CARTESIA_API_KEY, sk_car_…) on 2026-09-27, job
 * #440, at Tom's ask: GET /usage/credits answered 401 "You must be logged in
 * to access this endpoint" under both Cartesia-Version 2025-04-16 and
 * 2026-08-14 (Bearer and X-API-Key alike); the same key answered GET /voices/
 * 200 in the same minute, so the key is good and the endpoint wants more. The
 * public API index lists /usage/credits under "Admin > Usage". /v1/usage/credits
 * is 404. So: the normal key CANNOT read usage; an admin key is required.
 */
/**
 * PROVIDER-CALIBRATED CYCLE STOP (cs #773·AX, Kai 2026-12-15). The ledger sums CHARACTERS sent since the
 * calendar cycleStartDay, but a provider's pool is its own unit over its own billing cycle: ElevenLabs bills
 * credits (eleven_flash_v2_5, our default, costs 0.5 credit/char) and resets on the subscription anniversary,
 * not the 1st. On 15 Dec the ledger said 333,775 "of 351,350" and refused, while the account read 76,584 used.
 * So when the provider's usage was read, the stop the ledger enforces is moved to: ledger cycle at the read +
 * the provider's real remaining headroom (stop share x its limit - its used), counting each new char as a full
 * credit (conservative). The pool size is never raised; an unread provider keeps the plain ledger stop.
 */
function providerCalibratedCycleCap(b, u, t) {
  if (b.overageAllowed || !u || !Number.isFinite(u.usedChars)) return null
  const pool = u.limitChars || b.monthlyPoolChars
  const headroom = Math.max(0, Math.floor(b.stopAtShareOfPool * pool) - u.usedChars)
  return { cycleCapChars: (Number(t && t.cycle) || 0) + headroom, providerUsed: u.usedChars, pool, at: Date.now() }
}

function liveUsageReaders(env = process.env, { now = () => Date.now(), cycleStartDay = () => 1 } = {}) {
  const readers = {}
  if (env.ELEVENLABS_API_KEY) {
    readers.elevenlabs = async () => {
      // One retry at a longer wait (cs #413): the only unreadable read on record (14 Dec 19:53Z) was the
      // 10 s timeout under box load, not a refused key — and one unreadable read caps the run at 20k chars.
      const ask = (ms) => fetch('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': env.ELEVENLABS_API_KEY }, signal: AbortSignal.timeout(ms) })
      let r
      try { r = await ask(10000) } catch (e) { if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) r = await ask(25000); else throw e }
      if (!r.ok) throw new Error(`elevenlabs subscription ${r.status}`)
      const j = await r.json()
      return { usedChars: j.character_count, limitChars: j.character_limit, resetAt: j.next_character_count_reset_unix ? new Date(j.next_character_count_reset_unix * 1000).toISOString() : null }
    }
  }
  if (env.CARTESIA_ADMIN_API_KEY) {
    readers.cartesia = async () => {
      const start = new Date(cycleStart(now(), cycleStartDay('cartesia'))).toISOString()
      const url = `https://api.cartesia.ai/usage/credits?start_ts=${encodeURIComponent(start)}&end_ts=${encodeURIComponent(new Date(now()).toISOString())}`
      const r = await fetch(url, { headers: { Authorization: `Bearer ${env.CARTESIA_ADMIN_API_KEY}`, 'Cartesia-Version': env.CARTESIA_USAGE_VERSION || '2026-08-14' }, signal: AbortSignal.timeout(10000) })
      if (!r.ok) throw new Error(`cartesia /usage/credits ${r.status}`)
      const j = await r.json()
      if (!Array.isArray(j?.data)) throw new Error('cartesia /usage/credits: no data array')
      return { usedChars: j.data.reduce((n, b) => n + (Number(b.credits) || 0), 0), limitChars: null }
    }
  }
  return readers
}

// ─── The process-wide guard every door uses ─────────────────────────────────

let shared = null
function spendGuard() {
  if (!shared) {
    shared = createSpendGuard({
      usageReaders: liveUsageReaders(process.env, {
        cycleStartDay: (p) => { try { return loadLimits({ budgetPath: COMMITTED_BUDGET_PATH, nowMs: Date.now() }).providers[p]?.cycleStartDay || 1 } catch { return 1 } },
      }),
    })
  }
  return shared
}
/** Tests inject a guard (or null to rebuild the default). */
function useSpendGuard(g) { shared = g }

module.exports = {
  tellWatson,
  createSpendGuard,
  spendGuard,
  useSpendGuard,
  liveUsageReaders,
  supabaseSpendStore,
  pgSpendStore,
  memorySpendStore,
  loadLimits,
  applyLimits,
  raiseInForce,
  jobMatches,
  TtsSpendGuardError,
  TOTAL_DAILY_CAP_CHARS,
  TOTAL_DAILY_CEILING_CHARS,
  COMMISSIONED_REPEAT_MAX,
  JOB_HOLD_STALE_MS,
  JOB_HOLD_HEARTBEAT_MS,
  JOB_HOLD_MAX_TTL_SECONDS,
  surfaceCommissionChecker,
  repeatKey,
  repeatTextKey,
  cycleStart,
  providerCalibratedCycleCap,
  effectiveStopShare,
  DEFAULT_BUDGETS,
  DEFAULT_REPEAT,
  DEFAULT_DIVERGENCE,
  KNOWN_USAGE_LIMITS,
  RAISE_MAX_DAYS,
  ALLOWANCE_PROVIDERS,
  isAllowanceProvider,
  dailyLineMessage,
  noticeRoute,
  raiseNeedsTom,
}
