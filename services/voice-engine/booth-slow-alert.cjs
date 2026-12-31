/**
 * BOOTH SLOW ALERT (cs #948). The booth got slow twice in December (cs #936, cs #948) and both times Aran found it, while
 * recording. #948 grew for two weeks unseen: the pin list went from 231 to 4,863 entries by 18 Dec, each list build froze
 * the API longer, and nobody recorded until 31 Dec. So two things are watched, and Kai's Watson room is told:
 *   - BUILDS: 3 of the last 5 list builds froze the process for 1.5 s or more. Lists are rebuilt all day with nobody
 *     recording, so this one speaks before a recordist meets it. After #948 a build freezes it for about 0.3 s.
 *   - TAKES: 3 of a voice's last 5 takes, inside 15 min, took over 8 s.
 * One bad take or build says nothing. Fire and forget, like take-failure-alert.cjs, whose door it uses.
 */
const { defaultNotify, ALERT_TO } = require('./take-failure-alert.cjs')

const SLOW_TAKE_MS = 8000
const FROZEN_BUILD_MS = 1500
const OF_LAST = 5
const NEEDED = 3
const TAKE_WINDOW_MS = 15 * 60 * 1000
const REPEAT_MS = 6 * 60 * 60 * 1000

function createBoothSlowAlert({ notify = defaultNotify, now = () => Date.now(), logger = console } = {}) {
  const takes = new Map() // voiceId -> [{ at, ms, frozenMs, builds }]
  let builds = []
  const saidAt = new Map() // what -> when it was last said
  function say(what, text) {
    if (saidAt.has(what) && now() - saidAt.get(what) < REPEAT_MS) return null
    saidAt.set(what, now())
    Promise.resolve().then(() => notify({ toPerson: ALERT_TO, text, relay: 'booth-slow' }))
      .catch((e) => logger.warn(`[BoothSlowAlert] notice not sent: ${e && e.message}`))
    return text
  }
  const secs = (ms) => (ms / 1000).toFixed(1)
  /** Once per answered take. Returns the notice it sent, or null (for tests). */
  function onTake({ voiceId, ms, frozenMs = 0, builds: running = 0, stages = '' }) {
    const v = String(voiceId || '?')
    const recent = [...(takes.get(v) || []), { at: now(), ms, frozenMs, running, stages }].filter((t) => now() - t.at <= TAKE_WINDOW_MS).slice(-OF_LAST)
    takes.set(v, recent)
    const slow = recent.filter((t) => t.ms > SLOW_TAKE_MS)
    if (slow.length < NEEDED) return null
    const worst = slow.reduce((a, b) => (b.ms > a.ms ? b : a))
    return say(`take ${v}`, `Popty booth: takes are SLOW for ${v}: ${slow.length} of the last ${recent.length} took over ${SLOW_TAKE_MS / 1000} s (${recent.map((t) => secs(t.ms)).join(', ')} s). The slowest had the whole process frozen for ${secs(worst.frozenMs)} s with ${worst.running} list build(s) running; stages ${worst.stages || 'unknown'}. The takes are being stored. Look at the [BoothTake] and [BoothBuild] lines in the API log.`)
  }
  /** Once per finished list build. */
  function onBuild({ voiceId, frozenMaxMs }) {
    builds = [...builds, { voiceId, frozenMaxMs }].slice(-OF_LAST)
    const bad = builds.filter((b) => b.frozenMaxMs >= FROZEN_BUILD_MS)
    if (bad.length < NEEDED) return null
    return say('build', `Popty booth: list builds are FREEZING the API: ${bad.length} of the last ${builds.length} held it for ${bad.map((b) => `${secs(b.frozenMaxMs)} s (${b.voiceId})`).join(', ')}. The next person to record will have slow takes. Find the code with: node --cpu-prof tools/recording/booth-build-profile.cjs <voice> (nightly copy, cs #948).`)
  }
  return { onTake, onBuild }
}

module.exports = { createBoothSlowAlert, SLOW_TAKE_MS, FROZEN_BUILD_MS, REPEAT_MS }
