/**
 * PUBLISH WATCH (cs #527, 2026-12-23): no edit may stay missing from the Cloudflare files learners play.
 *
 * The publish hook (publish-chunks.cjs) runs only where code bumps the course version. Most booth takes link a clip
 * without a bump (pod lines, take G, LEGO and phrase slots), a restart drops a pending debounce timer, and a publish
 * that ran out of time answers 202. In each case learners kept the old clip and nothing said so.
 *
 * So this asks the one question that covers them all: do the files carry the course's current version? The database
 * moves courses.content_stamp on every LEGO, phrase, clip and pod-sentence change, the app answers it at
 * bundle?head=1, and the published head.json carries the version and the stamp it was built from.
 *
 * bundle?head=1 is NOT cached: each answer costs the live database at least three small reads, and asking it for every
 * course every tick was about 1,000 answers an hour (cs #528, 27 Dec 2026). So each tick makes ONE read of all the
 * courses' stamps and asks head=1 only for a course being followed or whose stamp has moved since it was last in step.
 * A version can also move without the stamp (the script shape, an app release, a published file put back), so a
 * twelfth of the courses are looked at each tick whatever their stamp: every course within the hour. The first tick
 * after a start looks at all of them. If the stamps cannot be read, only the followed courses and that tick's twelfth
 * are looked at: a struggling database is not asked for more.
 *
 *   behind and still for SETTLE_MS   -> publish it (at most once per course per REPUBLISH_MS: each is a whole-course read)
 *   behind for ALARM_MS with the files not moving, or the publish failed, or it cannot be read
 *                                    -> tell Kai's Watson, once per REALARM_MS
 *   files moved on or back in step after an alarm -> say so
 *
 * Steady edits (the nightly Resemble run) mean the versions may not match for hours while the files are republished
 * about hourly. That is not a fault, so the clock starts again whenever the published files move forward; it runs out
 * only when they stop moving. Files put back to an older edit are not a move forward.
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
const ROUND_TICKS = 12 // every course is looked at at least once in this many ticks, changed or not
const FILES_ORIGIN ='https://audio.ssicdn.com'
const MAX_PAGES = 20 // a publish that answers done:false is called again, as the Resemble queue does

async function readVersion(url, fetchImpl = fetch) {
  const res = await fetchImpl(url, { cache: 'no-store', signal: AbortSignal.timeout(20 * 1000) })
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  const { contentVersion, contentStamp, publishedAt } = await res.json()
  if (!contentVersion) throw new Error(`${url} names no version`)
  return { version: String(contentVersion), stamp: Date.parse(contentStamp) || null, publishedAt: Date.parse(publishedAt) || null }
}

/** One read: course -> its content_stamp in ms (null when it has none). */
async function readStamps(courses, db = require('../supabase-client.cjs').getClient()) {
  const { data, error } = await db.from('courses').select('course_code, content_stamp').in('course_code', courses)
  if (error) throw new Error(error.message)
  return new Map(data.map((c) => [c.course_code, Date.parse(c.content_stamp) || null]))
}

function createPublishWatch({
  env = process.env, now = () => Date.now(), logger = console, publish = publishCourse,
  notify = (n) => require('../voice-engine/take-failure-alert.cjs').defaultNotify(n),
  read = readVersion, stamps = readStamps,
} = {}) {
  const seen = new Map() // course -> { behindSince, unreadableSince, files, wanted, wantedSince, triedAt, error, alarmedAt }
  const inStep = new Map() // course -> the stamp its files carried when they last matched
  let ticks = 0
  let running = false
  let timer = null

  async function tell(text) {
    try { await notify({ toPerson: 'kai', text, relay: 'publish-watch' }); return true }
    catch (e) { logger.error(`[PublishWatch] alarm not sent: ${e.message}`); return false }
  }

  async function alarm(course, s, why) {
    if (s.alarmedAt && now() - s.alarmedAt < REALARM_MS) return
    const at = s.files?.publishedAt
    const age = at
      ? `were last updated ${Math.round((now() - at) / MIN)} minutes ago (${new Date(at).toISOString().slice(0, 16).replace('T', ' ')} UTC)`
      : 'have no readable time of last update'
    logger.error(`[PublishWatch] ${course} ALARM: files ${age}: ${why}`)
    if (await tell(`Popty: ${course}'s published files ${age}. Learners do not get edits made since then. ${why}`)) s.alarmedAt = now()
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
      s.unreadableSince ||= now()
      seen.set(course, s)
      if (now() - s.unreadableSince >= REPUBLISH_MS) await alarm(course, s, `The check itself cannot read the versions: ${e.message}`)
      return 'unreadable'
    }
    s.unreadableSince = null
    inStep.delete(course)
    if (live.version === files.version) {
      inStep.set(course, files.stamp)
      if (s.alarmedAt) await tell(`Popty: ${course}'s published files are up to date again.`)
      seen.delete(course)
      return 'in step'
    }
    const was = s.files
    if (was && was.version !== files.version && !(files.stamp < was.stamp)) {
      s.behindSince = now()
      s.error = null
      if (s.alarmedAt && await tell(`Popty: ${course}'s published files are being updated again; newer edits are still to follow.`)) s.alarmedAt = null
    }
    s.files = files
    s.behindSince ||= now()
    if (s.wanted !== live.version) { s.wanted = live.version; s.wantedSince = now() }
    seen.set(course, s)

    const settled = now() - s.wantedSince >= SETTLE_MS || now() - s.behindSince >= REPUBLISH_MS
    if (settled && (!s.triedAt || now() - s.triedAt >= REPUBLISH_MS)) {
      s.triedAt = now()
      logger.log(`[PublishWatch] ${course} files ${files.version}, course ${live.version}: publishing`)
      let r
      for (let i = 0; i < MAX_PAGES; i++) { r = await publish(course, { env, log: logger }); if (!r.ok || r.body?.done !== false) break }
      s.error = r.ok && r.body?.done !== false ? null : String(r.skipped || r.body?.error || (r.ok ? 'it never finished' : `status ${r.status}`))
      if (s.error) await alarm(course, s, `Publishing it again failed: ${s.error}`)
      return s.error ? 'publish failed' : 'published'
    }
    if (now() - s.behindSince >= ALARM_MS) await alarm(course, s, s.error ? `The last publish failed: ${s.error}` : `Edits are waiting and the files have not moved for ${Math.round((now() - s.behindSince) / MIN)} minutes.`)
    return 'behind'
  }

  async function tick() {
    if (running) return null
    running = true
    const out = {}
    try {
      const cfg = publishConfig(env)
      if (!cfg.enabled) return out
      const courses = [...cfg.courses]
      const turn = ticks++ % ROUND_TICKS
      let at = null
      try { at = await stamps(courses) } catch (e) { logger.error(`[PublishWatch] course stamps not read: ${e.message}`) }
      for (const [i, course] of courses.entries()) {
        const moved = at !== null && (!inStep.has(course) || inStep.get(course) !== (at.get(course) ?? null))
        if (!moved && !seen.has(course) && i % ROUND_TICKS !== turn) { out[course] = 'unchanged'; continue }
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

module.exports = { createPublishWatch, readVersion, readStamps, TICK_MS, SETTLE_MS, REPUBLISH_MS, ALARM_MS, REALARM_MS }
