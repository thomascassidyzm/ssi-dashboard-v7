/**
 * Ask the SSi learning app to republish a course's Cloudflare chunk files
 * (job #642·AY, Cloudflare-first). Popty calls this whenever a course's
 * learner-audible content changes; the app route is idempotent and only
 * rewrites chunks whose content changed, returning counts.
 *
 *   POST <SSI_PUBLISH_ORIGIN>/api/courses/<code>/publish-chunks
 *   Authorization: Bearer <SSI_PUBLISH_BEARER>
 *
 * OFF BY DEFAULT: nothing happens unless SSI_PUBLISH_ORIGIN, SSI_PUBLISH_BEARER
 * and SSI_PUBLISH_COURSES (comma list) are all set and the course is listed.
 *
 * schedulePublish() is the hook: debounced per course (SSI_PUBLISH_DEBOUNCE_MS,
 * default 3 min after the LAST change), fire-and-forget, never throws, one
 * retry at most, one log line per publish. Timers are unref'd so they never
 * keep a one-shot tool alive (tools publish explicitly with publishCourse()).
 */

const DEFAULT_DEBOUNCE_MS = 3 * 60 * 1000
const TIMEOUT_MS = 120 * 1000
const RETRY_DELAY_MS = 30 * 1000

function publishConfig(env = process.env) {
  const origin = String(env.SSI_PUBLISH_ORIGIN || '').trim().replace(/\/+$/, '')
  // The route checks the SSi service-role key, which Popty already holds as SUPABASE_SERVICE_KEY:
  // reuse it rather than copy the secret into a second setting (cs #19·AZ).
  const bearer = String(env.SSI_PUBLISH_BEARER || env.SUPABASE_SERVICE_KEY || '').trim()
  const courses = new Set(String(env.SSI_PUBLISH_COURSES || '').split(',').map(s => s.trim()).filter(Boolean))
  const d = Number(env.SSI_PUBLISH_DEBOUNCE_MS)
  const debounceMs = Number.isFinite(d) && d >= 0 ? d : DEFAULT_DEBOUNCE_MS
  return { origin, bearer, courses, debounceMs, enabled: Boolean(origin && bearer && courses.size) }
}

function isPublishable(courseCode, cfg = publishConfig()) {
  return cfg.enabled && cfg.courses.has(courseCode)
}

async function postOnce(cfg, courseCode) {
  const url = `${cfg.origin}/api/courses/${encodeURIComponent(courseCode)}/publish-chunks`
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.bearer}`, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const text = await res.text()
  let body = null
  try { body = JSON.parse(text) } catch { body = { raw: text.slice(0, 300) } }
  return { ok: res.ok, status: res.status, body }
}

/**
 * Publish one course now. Never throws. Returns { ok, status, body, skipped? }.
 * Retries once (after RETRY_DELAY_MS) on a network error or 5xx; a 4xx is the answer.
 */
async function publishCourse(courseCode, { env = process.env, retryDelayMs = RETRY_DELAY_MS, log = console } = {}) {
  const cfg = publishConfig(env)
  if (!isPublishable(courseCode, cfg)) {
    return { ok: false, skipped: cfg.enabled ? 'course not in SSI_PUBLISH_COURSES' : 'publish env not set' }
  }
  let result
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      result = await postOnce(cfg, courseCode)
    } catch (err) {
      result = { ok: false, status: 0, body: { error: err.message } }
    }
    if (result.ok || (result.status >= 400 && result.status < 500) || attempt === 2) break
    await new Promise(r => setTimeout(r, retryDelayMs))
  }
  const counts = result.body && typeof result.body === 'object' ? JSON.stringify(result.body).slice(0, 400) : ''
  const line = `[PublishChunks] ${courseCode} → ${cfg.origin} status=${result.status} ${result.ok ? 'ok' : 'PUBLISH FAILED'} ${counts}`
  ;(result.ok ? log.log : log.error).call(log, line)
  return result
}

const timers = new Map()

/** Debounced, fire-and-forget hook. Safe to call from any save path; never throws. */
function schedulePublish(courseCode) {
  try {
    const cfg = publishConfig()
    if (!courseCode || !isPublishable(courseCode, cfg)) return false
    // Serverless (popty.app runs on Vercel): a function is frozen once it answers, so a
    // debounce timer never fires. Publish now and keep the function alive with the
    // platform's waitUntil (the hook @vercel/functions wraps). cs #19·AZ
    const ctx = globalThis[Symbol.for('@vercel/request-context')]
    const waitUntil = ctx && ctx.get && ctx.get() && ctx.get().waitUntil
    if (process.env.VERCEL && typeof waitUntil === 'function') {
      waitUntil(publishCourse(courseCode).catch(() => {}))
      return true
    }
    clearTimeout(timers.get(courseCode))
    const t = setTimeout(() => {
      timers.delete(courseCode)
      publishCourse(courseCode).catch(() => {})
    }, cfg.debounceMs)
    if (t.unref) t.unref()
    timers.set(courseCode, t)
    return true
  } catch {
    return false
  }
}

module.exports = { publishConfig, isPublishable, publishCourse, schedulePublish }
