/**
 * PUBLISH WATCH (cs #527, 2026-12-23): no edit may stay missing from the Cloudflare files learners play.
 *
 * The publish hook (publish-chunks.cjs) runs only where code bumps the course version. Most booth takes link a clip
 * without a bump (pod lines, take G, LEGO and phrase slots), a restart drops a pending debounce timer, and a publish
 * that ran out of time answers 202. In each case learners kept the old clip and nothing said so.
 *
 * So this asks the one question that covers them all: do the files carry the course's current version? The database
 * moves courses.content_stamp on every LEGO, phrase, clip and pod-sentence change, the app answers it at
 * bundle?head=1 (one small row, edge-cached), and the published head.json carries the version it was built from.
 * Both are public: no database access and no key here.
 *
 *   behind and still for SETTLE_MS   -> publish it (at most once per course per REPUBLISH_MS: each is a whole-course read)
 *   behind for ALARM_MS, or the publish failed, or it cannot be read -> tell Kai's Watson, once per REALARM_MS
 *   back in step after an alarm      -> say so
 *
 * One course at a time. A course whose stamp never settles (a long render) is published anyway once REPUBLISH_MS has
 * passed since it fell behind. State is in memory: a restart only starts the clocks again.
 */
const { publishConfig, publishCourse } = require('./publish-chunks.cjs')

const MIN = 60 * 1000
const TICK_MS = 5 * MIN
const SETTLE_MS = 10 * MIN
const REPUBLISH_MS = 60 * MIN
const ALARM_MS = 3 * 60 * MIN
const REALARM_MS = 6 * 60 * MIN
const FILES_ORIGIN = 'https://audio.ssicdn.com'
const MAX_PAGES = 20 // a publish that answers done:false is called again, as the Resemble queue does

async function readVersion(url, fetchImpl = fetch) {
  const res = await fetchImpl(url, { cache: 'no-store', signal: AbortSignal.timeout(20 * 1000) })
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  const v = (await res.json()).contentVersion
  if (!v) throw new Error(`${url} names no version`)
  return String(v)
}

function createPublishWatch({
  env = process.env, now = () => Date.now(), logger = console, publish = publishCourse,
  notify = (n) => require('../voice-engine/take-failure-alert.cjs').defaultNotify(n),
  read = readVersion,
} = {}) {
  const seen = new Map() // course -> { behindSince, wanted, wantedSince, triedAt, error, alarmedAt }
  let running = false
  let timer = null

  async function tell(text) {
    try { await notify({ toPerson: 'kai', text, relay: 'publish-watch' }); return true }
    catch (e) { logger.error(`[PublishWatch] alarm not sent: ${e.message}`); return false }
  }

  async function alarm(course, s, why) {
    if (s.alarmedAt && now() - s.alarmedAt < REALARM_MS) return
    const mins = Math.round((now() - s.behindSince) / MIN)
    logger.error(`[PublishWatch] ${course} BEHIND ${mins} min: ${why}`)
    if (await tell(`Popty: ${course}'s published files have been behind its edits for ${mins} minutes, so learners still get the old version. ${why}`)) s.alarmedAt = now()
  }

  async function checkCourse(course, cfg) {
    const s = seen.get(course) || {}
    let live, files
    try {
      ;[live, files] = await Promise.all([
        read(`${cfg.origin}/api/courses/${encodeURIComponent(course)}/bundle?head=1`),
        read(`${FILES_ORIGIN}/c/${encodeURIComponent(course)}/head.json`),
      ])
    } catch (e) {
      s.behindSince ||= now()
      seen.set(course, s)
      if (now() - s.behindSince >= REPUBLISH_MS) await alarm(course, s, `The check itself cannot read the versions: ${e.message}`)
      return 'unreadable'
    }
    if (live === files) {
      if (s.alarmedAt) await tell(`Popty: ${course}'s published files are up to date again.`)
      seen.delete(course)
      return 'in step'
    }
    s.behindSince ||= now()
    if (s.wanted !== live) { s.wanted = live; s.wantedSince = now() }
    seen.set(course, s)

    const settled = now() - s.wantedSince >= SETTLE_MS || now() - s.behindSince >= REPUBLISH_MS
    if (settled && (!s.triedAt || now() - s.triedAt >= REPUBLISH_MS)) {
      s.triedAt = now()
      logger.log(`[PublishWatch] ${course} files ${files}, course ${live}: publishing`)
      let r
      for (let i = 0; i < MAX_PAGES; i++) { r = await publish(course, { env, log: logger }); if (!r.ok || r.body?.done !== false) break }
      s.error = r.ok && r.body?.done !== false ? null : String(r.skipped || r.body?.error || (r.ok ? 'it never finished' : `status ${r.status}`))
      if (s.error) await alarm(course, s, `Publishing it again failed: ${s.error}`)
      return s.error ? 'publish failed' : 'published'
    }
    if (now() - s.behindSince >= ALARM_MS) await alarm(course, s, s.error ? `The last publish failed: ${s.error}` : 'It has been published again and is still behind.')
    return 'behind'
  }

  async function tick() {
    if (running) return null
    running = true
    const out = {}
    try {
      const cfg = publishConfig(env)
      if (!cfg.enabled) return out
      for (const course of cfg.courses) {
        try { out[course] = await checkCourse(course, cfg) } catch (e) { out[course] = 'error'; logger.error(`[PublishWatch] ${course}: ${e.message}`) }
      }
      return out
    } finally { running = false }
  }

  function start() {
    if (timer || !publishConfig(env).enabled) return false
    timer = setInterval(() => { tick().catch(() => {}) }, TICK_MS)
    timer.unref?.()
    logger.log(`[PublishWatch] watching ${[...publishConfig(env).courses].join(', ')}`)
    return true
  }

  return { tick, start, state: seen }
}

module.exports = { createPublishWatch, readVersion, TICK_MS, SETTLE_MS, REPUBLISH_MS, ALARM_MS, REALARM_MS }
