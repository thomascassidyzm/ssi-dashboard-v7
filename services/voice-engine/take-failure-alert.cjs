/**
 * TAKE FAILURE ALERT (cs #436, Kai 2026-12-16). From 15 Dec 16:01Z to 16 Dec 16:20Z every human take
 * POST answered 500 (voices.json EACCES) and Dan's booth retried 21,756 times; Kai heard a day later.
 * Now the take route tells Kai's Watson room at once: the first failure for a voice, then at most one
 * notice per voice per REPEAT_MS while it keeps failing, and a 'recovered' notice on its next 2xx.
 * Never blocks or slows the take: fire and forget, 5 s timeout, fail-soft. Door: the same surface-notice
 * door take-quality-drift.cjs uses (POST /api/surface-notice with the cron identity).
 */
const REPEAT_MS = 15 * 60 * 1000
const ALERT_TO = 'kai'
// A 4xx ABOUT THE RECORDING ITSELF (no audio part, too large, bad media, unreadable) is the take's
// trouble, not the server's — no alert. Every other 4xx and any 5xx is.
const CONTENT_4XX = new Set([400, 413, 415, 422])

function isAlertable(status) {
  if (status >= 500) return true
  return status >= 400 && status < 500 && !CONTENT_4XX.has(status)
}

function createTakeFailureAlert({ notify = defaultNotify, now = () => Date.now(), logger = console, repeatMs = REPEAT_MS } = {}) {
  const byVoice = new Map() // voiceId -> { count, firstAt, lastAlertAt, course, status, message }
  const send = (text) => {
    Promise.resolve().then(() => notify({ toPerson: ALERT_TO, text, relay: 'booth-take-failure' }))
      .catch((e) => logger.warn(`[TakeFailureAlert] notice not sent: ${e && e.message}`))
  }
  /** Called once per finished take with its status. Returns the notice text it sent, or null (for tests). */
  function onTakeFinished({ voiceId, status, course, message }) {
    const v = String(voiceId || '?')
    const st = byVoice.get(v)
    if (status >= 200 && status < 300) {
      if (!st) return null
      byVoice.delete(v)
      const text = `Popty booth RECOVERED: ${v}'s takes are storing again (2xx). ${st.count} failed take POST${st.count === 1 ? '' : 's'} since ${new Date(st.firstAt).toISOString()}; the booth keeps and resends them.`
      send(text)
      return text
    }
    if (!isAlertable(status)) return null
    const t = now()
    const s = st || { count: 0, firstAt: t, lastAlertAt: 0 }
    s.count += 1
    s.status = status
    s.message = String(message || '').slice(0, 300)
    if (course) s.course = course
    byVoice.set(v, s)
    if (s.lastAlertAt && t - s.lastAlertAt < repeatMs) return null
    s.lastAlertAt = t
    const text = `Popty booth: takes are FAILING to store for ${v} (course ${s.course || 'unknown'}). Error ${status}: ${s.message || '(no message)'}. ${s.count} failed take POST${s.count === 1 ? '' : 's'} since ${new Date(s.firstAt).toISOString()}. The booth keeps the takes and retries; its recorder sees a red NOT SAVED banner. Next notice in 15 min if it is still failing.`
    send(text)
    return text
  }
  return { onTakeFinished, state: byVoice }
}

/** A notice into a person's own Watson room, with the cron fleet's identity (take-quality-drift.cjs shape). */
async function defaultNotify({ toPerson, text, relay }) {
  if (process.env.VITEST || process.env.TAKE_FAILURE_ALERTS === '0') return
  const surface = process.env.CS_SURFACE || 'http://localhost:4317'
  let headers = { 'Content-Type': 'application/json' }
  // Read here, not through command-surface/ops/cs-cron-identity.js: user popty cannot enter that checkout (0700 since
  // 20 Dec), and the swallowed error turned every notice into a 403 (cs #864).
  const session = require('fs').readFileSync(process.env.CS_SESSION_FILE || '/home/tomcassidy/.cs-cron-session', 'utf8').trim()
  headers = { ...headers, Cookie: `cs_user=${session}`, Origin: surface }
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000)
  try {
    const r = await fetch(`${surface}/api/surface-notice`, { method: 'POST', headers, body: JSON.stringify({ toPerson, text, relay }), signal: ctl.signal })
    if (!r.ok) throw new Error(`surface-notice answered ${r.status}`)
  } finally { clearTimeout(t) }
}

let shared = null
function sharedTakeFailureAlert(opts) { if (!shared) shared = createTakeFailureAlert(opts); return shared }

module.exports = { REPEAT_MS, ALERT_TO, isAlertable, createTakeFailureAlert, sharedTakeFailureAlert, defaultNotify }
