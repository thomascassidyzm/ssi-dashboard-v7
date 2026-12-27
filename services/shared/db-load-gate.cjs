'use strict'
/**
 * THE LIVE SSi DB LOAD GATE for Popty's own processes (cs job #835, 2026-11-18).
 *
 * Tom's ruling r-2026-11-18-no-watson-or-worker-any-owner: "No Watson or worker, any owner (Kai
 * included), ever hammers the live SSi database: bulk/background writes are throttled by a code-
 * enforced load governor that backs off when the DB is busy, so learners never feel it."
 *
 * Why Popty needs its own. Workers are governed by command-surface's db-worker-guard (loaded into every
 * worker node process). But Popty's services are NOT workers: they run as user popty in system.slice,
 * write with the service key (Supabase REST) and the owner login (pg), and are the path every course
 * job's edits and renders actually take (sister-prop, content jobs and cleanup all post to Popty
 * routes). On 18 Nov 19:54Z production stalled under exactly that load. So the gate sits HERE, in-process,
 * at the bottom: every live Supabase REST call (globalThis.fetch to <ref>.supabase.co/rest/v1/) and
 * every pg statement to a live host from this process goes through ONE adaptive governor, the same
 * module db-worker-guard uses (command-surface ops/db-load-governor.cjs; a vendored copy sits beside
 * this file, and the higher GOVERNOR_VERSION wins). Calm DB: no limit at all within a minute or so.
 * Busy DB (learner backends waiting, a learner statement slow, own latency climbing, or no signal):
 * rate and concurrency halve, down to one statement per 5 s. Learners' own traffic never comes near it.
 *
 * Use: the FIRST lines of every service entrypoint, before anything creates a Supabase or pg client:
 *   require('dotenv').config()
 *   require('./shared/db-load-gate.cjs').install('popty-production-api')
 * Pre-flight refusal: tools/check-service-syntax.cjs (each unit's ExecStartPre) refuses to start a
 * service entrypoint that does not install this gate — bypassing it is a failed start, not a habit.
 *
 * Seeing it: journalctl -u popty-production-api | grep db-load-governor (one line per level change,
 * a HELD BACK line when a minute was mostly waiting), ops_events source db-load-governor, and
 * GET /health → dbLoadGate.
 */

const path = require('path')
const os = require('os')
const { AsyncLocalStorage } = require('async_hooks')

// A PERSON WAITING IS NEVER THROTTLED (cs #965, 2026-11-19; decision under r-2026-11-18-no-watson-or-worker):
// the governor is for bulk/background writes. On 19 Nov it held Eleri's booth home summary for >200 s because a
// slow teacher-dashboard view kept it red. So a statement made while serving an interactive human HTTP request
// runs straight through. Positive marking only: a request is interactive only when its route is mounted behind
// interactiveHumans() AND it carries no agent/service identity header. Everything unmarked (batch endpoints,
// changeset apply, queue/worker loops, timers, any x-agent-id caller, /api/audio/render, edit-batch) stays governed.
const humanCtx = new AsyncLocalStorage()
const AGENT_HEADERS = ['x-agent-id', 'x-agent-role', 'x-service-name']
const bypass = { count: 0, lastPath: null, windowCount: 0 }
const inHumanRequest = () => humanCtx.getStore() === true
function noteBypass() {
  bypass.count++
  if (bypass.windowCount++ === 0) {
    const where = bypass.lastPath
    setTimeout(() => {
      try { process.stderr.write(`db-load-governor: ${state ? state.writer : 'popty'} let ${bypass.windowCount} statement(s) from interactive human requests bypass the gate in the last minute (e.g. ${where}); level stays ${state ? state.gov.status().level : '?'} for background work\n`) } catch {}
      bypass.windowCount = 0
    }, 60000).unref()
  }
}

// A SCRIPT ON THIS MACHINE IS NOT A PERSON AT THE BOOTH (cs #857·BD, 2026-12-27: a job read the booth lists and
// /coverage with a bare fetch, got the pass above, and ~2,321 reads a minute took the live DB to 861 MB free).
// Recorders often carry NO identity (a bare /r/<voice> link), so identity is never required of them. Instead a
// caller is a script only when EVERY sign says so: a direct loopback socket, addressed to localhost, with no proxy
// header (popty.app and the tunnel always add several), no browser header, no booth key or sign-in, and a
// command-line client's user agent. Anything short of that is let through, and logged when it is a local caller.
const PROXY_HEADERS = ['x-forwarded-for', 'x-real-ip', 'x-forwarded-host', 'x-forwarded-proto', 'forwarded', 'via', 'cf-ray', 'cf-connecting-ip', 'x-vercel-id']
const PERSON_HEADERS = ['origin', 'referer', 'cookie', 'authorization', 'x-booth-key']
const SCRIPT_UA = /^(node|undici|curl|wget|python|axios|got|node-fetch)\b/i
const TAKE_SAVE = /^\/api\/recording\/voice\/[^/]+\/take\/?$/
/** 'agent' | 'script' (both governed) | 'unsure' (passes, logged) | 'person' (passes). Pure. */
function boothCaller(req) {
  const h = req.headers || {}
  const url = String(req.originalUrl || req.url || '')
  // Saving a take never waits behind the brake, whoever sends it.
  if (req.method === 'POST' && TAKE_SAVE.test(url.split('?')[0])) return 'person'
  if (AGENT_HEADERS.some((k) => h[k])) return 'agent'
  if (req.method !== 'GET' && req.method !== 'HEAD') return 'person' // other booth writes: as before
  const addr = (req.socket && req.socket.remoteAddress) || ''
  const loopback = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1'
  if (PROXY_HEADERS.some((k) => h[k])) return 'person'
  if (!loopback) return 'unsure'
  if (h['x-agent-admin']) return 'agent' // tools/agent-admin/call.cjs signs with this header alone
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(String(h.host || ''))
  const browser = PERSON_HEADERS.some((k) => h[k]) || /[?&]k=/.test(url) ||
    Object.keys(h).some((k) => (k.startsWith('sec-fetch-') && k !== 'sec-fetch-mode') || k.startsWith('sec-ch-')) // node's own fetch sends sec-fetch-mode
  return local && !browser && SCRIPT_UA.test(String(h['user-agent'] || '')) ? 'script' : 'unsure'
}

// ONE SCRIPT READ AT A TIME: the booth lists and /coverage each read a whole language or more, so agents, scripts
// and the hourly warm take turns. A person is never in this line.
let laneTail = Promise.resolve()
let laneWaiting = 0
const LANE_MAX_MS = 5 * 60_000 // a read that never answers gives up its turn
const LANE_PATHS = /^\/api\/recording\/voice\/[^/]+(\/(rerecord|summary|tabs|review))?\/?$/ // /coverage joins the line in its own route, so callers can share one read
function backgroundLane(fn) {
  laneWaiting++
  const run = laneTail.then(() => { laneWaiting--; return fn() })
  let timer
  const ceiling = run.then(() => {}, () => {})
  laneTail = laneTail.then(() => Promise.race([ceiling, new Promise((r) => { timer = setTimeout(r, LANE_MAX_MS); timer.unref() })])).then(() => clearTimeout(timer))
  return run
}

/** Is this work being done for a script or agent on a booth route? (Never true for a person or a timer.) */
const inScriptRequest = () => humanCtx.getStore() === 'script'

/** Express middleware: mount in front of human-facing routes (the booth). Scripts and agents stay governed. */
function interactiveHumans(req, res, next) {
  const who = boothCaller(req)
  const path_ = String(req.originalUrl || req.url || '').split('?')[0].slice(0, 80)
  const say = (line) => { try { process.stderr.write(`[BoothCaller] ${new Date().toISOString()} ${line}\n`) } catch {} }
  const ua = JSON.stringify(String((req.headers || {})['user-agent'] || '').slice(0, 40))
  if (who === 'person' || who === 'unsure') {
    if (who === 'unsure') say(`unsure, let through: ${req.method} ${path_} ua=${ua}`)
    bypass.lastPath = `${req.method} ${path_}`
    return humanCtx.run(true, next)
  }
  if (req.method !== 'GET' || !LANE_PATHS.test(path_)) {
    if (path_ === '/api/recording/coverage') say(`${who} behind the brake: GET ${path_} ua=${ua}`)
    return humanCtx.run('script', next)
  }
  const t0 = Date.now()
  const ahead = laneWaiting
  backgroundLane(() => new Promise((done) => {
    if (res.destroyed) return done() // gave up while waiting: never start its reads
    say(`${who} behind the brake: GET ${path_} ua=${ua} waitedMs=${Date.now() - t0} ahead=${ahead}`)
    // The turn ends when the route answers, not when the caller hangs up: its reads run on after a hang-up.
    const end = res.end
    res.end = function (...a) { done(); return end.apply(this, a) }
    humanCtx.run('script', next)
  })).catch(next)
}

const MARK = Symbol.for('popty.dbLoadGate')
// The INSTANCE mark: a live, governed connection. Never read MARK off a client: MARK sits on Client.prototype
// (the patched-once flag), so every client inherited it and the governor's own probe re-entered acquire() —
// a deadlock (cold verifier #838).
const GOVERNED = Symbol.for('popty.dbLoadGate.governedClient')
const IN_TX = Symbol.for('popty.dbLoadGate.inTransaction')   // set at BEGIN, cleared at COMMIT/ROLLBACK (cs #247·AN)
const isLiveHost = (h) => /(^|\.)supabase\.(co|com)$/i.test(String(h || '').trim())
const isLiveRestUrl = (u) => /^https:\/\/[a-z0-9-]+\.supabase\.co\/rest\/v1\//i.test(String(u || ''))

/** The governor module: command-surface's when it is newer, else the vendored copy. */
function loadGovernorModule() {
  // cs #886·AN: the vendored copy is a LITERAL require so tools/deploy/unit-restart-set.cjs can follow it. The
  // old single loop over a path variable was unfollowable, so from 18 Nov every Popty deploy restarted all three units
  // ("unfollowable require … never spared") — a restart every few minutes on a busy merge day, dropping
  // in-flight API calls. The two outside-repo candidates carry the /* outside-repo */ marker the walker
  // honours: no repo deploy can change a file outside the repo, so they never decide a restart.
  const candidates = [
    process.env.CS_HOME && path.join(process.env.CS_HOME, 'ops', 'db-load-governor.cjs'),
    path.join(os.homedir(), 'command-surface', 'ops', 'db-load-governor.cjs'),
  ].filter(Boolean).map((f) => ({ f, load: () => require(/* outside-repo */ f) }))
  candidates.push({ f: path.join(__dirname, 'db-load-governor.cjs'), load: () => require('./db-load-governor.cjs') })
  let best = null
  for (const { f, load } of candidates) {
    try {
      const m = load()
      if (m && typeof m.createGovernor === 'function' && (!best || (m.GOVERNOR_VERSION || 0) > (best.m.GOVERNOR_VERSION || 0))) best = { m, f }
    } catch { /* next */ }
  }
  if (!best) throw new Error('db-load-gate: no load governor could be loaded (vendored services/shared/db-load-governor.cjs missing?) — refusing to run ungoverned')
  return best
}

let state = null

/** The probe login: the owner URL Popty services already hold (sees every backend's state). */
function probeConfig() {
  try {
    const url = require('./round-index-refresh.cjs').databaseUrl()
    return url ? { connectionString: url } : null
  } catch { return null }
}

function patchPg(gm, gov, writer) {
  let pg
  try { pg = require('pg') } catch { return null }
  const Client = pg.Client
  if (!Client || !Client.prototype || Client.prototype[MARK]) return Client
  const proto = Client.prototype
  proto[MARK] = true
  const origConnect = proto.connect
  proto.connect = function (...args) {
    try {
      if (isLiveHost(this.host) && !this[gm.PROBE]) {
        this[GOVERNED] = true
        const p = this.connectionParameters
        if (p) p.application_name = gm.governedAppName(writer, p.application_name)
      }
    } catch { /* stamping only */ }
    return origConnect.apply(this, args)
  }
  const origQuery = proto.query
  proto.query = function (...args) {
    if (!Object.prototype.hasOwnProperty.call(this, GOVERNED) || this[gm.PROBE]) return origQuery.apply(this, args)
    if (inHumanRequest()) { noteBypass(); return origQuery.apply(this, args) }
    // ONE GATE PER TRANSACTION (cs #247·AN, 2026-12-01). Gating every statement INSIDE an open transaction made
    // the governor a lock convoy: a batch held row locks (FOR UPDATE) while its next statement queued for a slot
    // that another batch held, blocked on those very locks until its 60 s statement_timeout — 41 s one-row
    // updates, "deadlock detected", and the waits kept the gauge amber, so concurrency stayed 1. The pace is
    // now taken at BEGIN; once a transaction is open its statements run straight through to COMMIT/ROLLBACK.
    const sql = typeof args[0] === 'string' ? args[0] : (args[0] && typeof args[0].text === 'string' ? args[0].text : '')
    if (this[IN_TX]) {
      if (/^\s*(COMMIT|END|ROLLBACK|ABORT)\b/i.test(sql) && !/^\s*ROLLBACK\s+TO\b/i.test(sql)) this[IN_TX] = false
      return origQuery.apply(this, args)
    }
    if (/^\s*(BEGIN|START\s+TRANSACTION)\b/i.test(sql)) this[IN_TX] = true
    const last = args[args.length - 1]
    if (args[0] && typeof args[0].submit === 'function') {
      const sub = args[0]
      gov.acquire().then((release) => {
        if (typeof sub.on === 'function') { sub.once('end', () => release()); sub.once('error', (e) => release(e)); setTimeout(() => release(), 60000).unref() } else release()
        origQuery.apply(this, args)
      })
      return sub
    }
    if (typeof last === 'function') {
      gov.acquire().then((release) => {
        args[args.length - 1] = (err, res) => { release(err); last(err, res) }
        origQuery.apply(this, args)
      })
      return undefined
    }
    return gov.acquire().then((release) => {
      let p
      try { p = origQuery.apply(this, args) } catch (e) { release(e); throw e }
      return Promise.resolve(p).then(async (r) => {
        // STAMP INSIDE THE TRANSACTION (cs #809·AX, 2026-12-15): through Supavisor the startup application_name
        // never reaches the pooled backend, so the watchdog saw edit-batch UPDATEs unstamped at 14:57Z even with
        // 7c21767a served. SET LOCAL lands on the backend that runs this transaction and ends with it.
        if (this[IN_TX] && /^\s*(BEGIN|START\s+TRANSACTION)\b/i.test(sql)) {
          try { await origQuery.call(this, "SELECT set_config('application_name', $1, true)", [gm.governedAppName(writer, this.connectionParameters && this.connectionParameters.application_name)]) } catch { /* stamping only */ }
        }
        release(); return r
      }, (e) => { release(e); throw e })
    })
  }
  return Client
}

function patchFetch(gov) {
  const g = globalThis
  if (typeof g.fetch !== 'function' || g.fetch[MARK]) return
  const orig = g.fetch
  const wrapped = function (input, init) {
    let url
    try { url = typeof input === 'string' ? input : (input && input.url) || String(input) } catch { return orig.call(this, input, init) }
    if (!isLiveRestUrl(url)) return orig.call(this, input, init)
    if (inHumanRequest()) { noteBypass(); return orig.call(this, input, init) }
    return gov.run(() => orig.call(this, input, init))
  }
  wrapped[MARK] = true
  g.fetch = wrapped
}

/**
 * Install the gate in this process. Idempotent. Throws if no governor loads: a Popty service never
 * reaches the live DB ungoverned. startRate: statements/s the gate opens at (it grows from there).
 */
function install(writer = path.basename(process.argv[1] || 'popty'), { startRate = 20 } = {}) {
  if (state) return state.gov
  const { m: gm, f } = loadGovernorModule()
  const gov = gm.createGovernor({ writer, startRate })
  const Client = patchPg(gm, gov, writer)
  const probe = probeConfig()
  if (Client && probe) gov.configure({ Client, probe })
  patchFetch(gov)
  state = { gov, writer, from: f, version: gm.GOVERNOR_VERSION }
  // Keep a real reading on hand even with no traffic, so /health's "governed" is earned, not assumed (#838).
  // One recorder-file read every 10 s (or, with no fresh sample, the probe's one light count).
  if (typeof gov.refresh === 'function') { gov.refresh().catch(() => {}); setInterval(() => { gov.refresh().catch(() => {}) }, 10000).unref() }
  globalThis[MARK] = true
  try { process.stderr.write(`db-load-gate: ${writer} governed (governor v${gm.GOVERNOR_VERSION} from ${f}; probe ${probe ? 'owner login' : 'none — freeze recorder only'})\n`) } catch {}
  return gov
}

/** For /health: is this process governed, and how is the governor reading the database right now. */
function status() {
  if (!state) return { installed: false, governed: false }
  const st = state.gov.status()
  // governed = installed AND holding a real load reading < 30 s old. An installed gate with no reading is
  // running slow (red) and says so, rather than claiming to see the database (#838).
  const measured = typeof state.gov.measured === 'function' ? state.gov.measured() : false
  return { installed: true, governed: measured, governor: `v${state.version}`, ...st, humanBypassed: bypass.count, ...(measured ? {} : { why: 'no real load reading yet (or none in 30 s): running slow until one arrives' }) }
}

/**
 * PACE AND STAMP ONE WRITE BATCH (cs #785·AX, 2026-12-15: an unpaced edit-batch UPDATE was flagged at 14:14Z).
 * Every statement is already governed by the patched pg/fetch; this adds one admission per batch through the same
 * governor (so a busy DB delays the batch before its transaction opens) and returns a stamp the caller writes into
 * its content-edit event, so the DB watchdog can see the level each batch ran at. Never throws: with no gate
 * installed it says so in the stamp.
 */
async function admitBatch(label, opCount = 0) {
  const t0 = Date.now()
  if (!state) return { governed: false, why: 'gate not installed', label, ops: opCount }
  await state.gov.run(async () => null)
  const st = state.gov.status()
  return { governed: true, writer: state.writer, governor: `v${state.version}`, level: st.level, rate: st.rate, waited_ms: Date.now() - t0, label, ops: opCount, at: new Date().toISOString() }
}

/** Throws when this process reaches for the live DB without the gate installed (call where a client is built). */
function assertGoverned(where = 'this process') {
  if (!globalThis[MARK]) throw new Error(`db-load-gate: ${where} is about to reach the live SSi DB without the load gate — install it first (require('./shared/db-load-gate.cjs').install(...)) — cs #835, Tom's ruling r-2026-11-18-no-watson-or-worker-any-owner`)
}

module.exports = { install, status, admitBatch, interactiveHumans, boothCaller, backgroundLane, inHumanRequest, inScriptRequest, assertGoverned, isLiveRestUrl, isLiveHost, loadGovernorModule }
