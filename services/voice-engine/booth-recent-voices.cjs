/**
 * booth-recent-voices.cjs — WHICH BOOTH VOICES WERE IN USE, remembered across a restart, so the
 * API can rebuild their queues straight after boot instead of on the reader's first tap.
 *
 * cs #409·AO (Aran, 2026-12-03): popty-production-api restarted five times in 35 minutes (main
 * auto-deploys), and the booth's per-voice queue cache lives in memory, so after each restart his
 * re-record batch waited on a whole cold queue build (12 s measured, 29 s under load) on
 * "Getting your lines…". Only voice ids and a time go to disk — never a line or a count; the queue
 * itself is always rebuilt from the database. (Since cs #455·AO the built queue is ALSO saved, as a
 * stale-only copy, by booth-queue-saved.cjs; this file still only names who to warm.)
 *
 * The router keeps a second one, `booth-taken-voices`: when each voice last SAVED A TAKE (cs #450).
 *
 * File: one small JSON object { voiceId: lastSeenMs }, written at most every WRITE_EVERY_MS.
 * A failed read or write is logged and ignored: the warm is a head start, never a gate.
 */
'use strict'
const fs = require('fs')
const path = require('path')

const RECENT_MS = 12 * 60 * 60_000
const MAX_VOICES = 8
const WRITE_EVERY_MS = 30_000

function defaultFile(name) {
  const dir = process.env.POPTY_WORK_STAMP_DIR || '/home/tomcassidy/.local/state/popty-work'
  const port = process.env.PRODUCTION_API_PORT || process.env.PORT || 'default'
  return path.join(dir, `${name}-${port}.json`)
}

/** The voices seen within `recentMs`, most recent first, at most `max`. Pure. */
function recentVoices(seen, { now = Date.now(), recentMs = RECENT_MS, max = MAX_VOICES } = {}) {
  return Object.entries(seen || {})
    .filter(([id, at]) => typeof id === 'string' && id && Number.isFinite(at) && now - at < recentMs)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([id]) => id)
}

function createRecentVoices({ name = 'booth-recent-voices', file = defaultFile(name), logger = console, now = () => Date.now(), fsImpl = fs } = {}) {
  let seen = {}
  try { seen = JSON.parse(fsImpl.readFileSync(file, 'utf8')) || {} } catch { seen = {} }
  let timer = null

  function flush() {
    timer = null
    try {
      // Forget the old ones as we go, so the file never grows.
      const keep = {}
      for (const id of recentVoices(seen, { now: now(), max: 64 })) keep[id] = seen[id]
      seen = keep
      fsImpl.writeFileSync(file, JSON.stringify(seen))
    } catch (e) {
      logger.warn(`[Recordist] recent booth voices not saved: ${e.message}`)
    }
  }

  function note(voiceId) {
    if (typeof voiceId !== 'string' || !voiceId) return
    seen[voiceId] = now()
    if (!timer) {
      timer = setTimeout(flush, WRITE_EVERY_MS)
      if (typeof timer.unref === 'function') timer.unref()
    }
  }

  return { note, list: () => recentVoices(seen, { now: now() }), lastAt: (voiceId) => seen[voiceId] || 0, flush }
}

module.exports = { createRecentVoices, recentVoices, RECENT_MS, MAX_VOICES }
