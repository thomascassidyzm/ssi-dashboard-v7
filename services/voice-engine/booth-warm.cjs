/**
 * booth-warm.cjs — THE HOURLY REFRESH OF THE BOOTH COPIES, one booth at a time, and only while the
 * live database has memory to spare (cs #961·BD). Moved out of recordist-router.cjs unchanged but
 * for the memory check, so the loop itself can be rehearsed with stubs.
 *
 * On 27 Dec 2026 it rebuilt six booths in a row (233 s) while the database's free memory fell from
 * 1,078 MB to 916 MB; nothing here looked. Now, before EACH booth, it reads the same memory log with
 * the same floor as the phrase cover (services/shared/db-memory-floor.cjs; no database read):
 *   - LOW: the turn ends there. One log line for the whole low spell. Nothing is queued: the next
 *     ordinary turn (WARM_TICK_MS) looks again.
 *   - BACK ABOVE THE FLOOR: every copy has aged past the hour by then, so rebuilding all that are due
 *     would be one long burst. At most CATCH_UP_PER_TURN are built per turn until none is left over.
 *   - UNREADABLE (log missing or stale): carries on, as the phrase cover does — dbFreeMemory says
 *     `low: false`. Logged once per spell. (waitForRoom, the bulk-run door, stops instead.)
 *
 * ONLY THE TIMER COMES THROUGH HERE. A person opening a booth calls homeQueueFor directly, and the
 * refresh their opening starts lives in recordist-queue-cache.cjs: neither reads this check.
 */
'use strict'
const { dbFreeMemory, FLOOR_MB } = require('../shared/db-memory-floor.cjs')

const CATCH_UP_PER_TURN = 2

/**
 * @param voiceIds  async () => the voices to keep warm
 * @param ageOf     (voiceId) => {ageMs, building} | null, the held copy
 * @param build     async (voiceId) => void, one booth's copy
 * @param lane      the one line background reads wait in (db-load-gate backgroundLane)
 */
function createBoothWarmer({ voiceIds, ageOf, build, lane, refreshMs, logger = console, memory = dbFreeMemory }) {
  let warming = false
  let paused = false
  let unknown = false
  let catchingUp = false

  /** May the next booth be built? Says so in the log only when the answer changes. */
  function room() {
    const { freeMB, low } = memory()
    if (low) {
      if (!paused) logger.warn(`[Recordist] booth warm paused ${new Date().toISOString()}: database free memory ${freeMB} MB, floor ${FLOOR_MB}; looks again at each normal turn`)
      paused = true
      catchingUp = true
      return false
    }
    if (freeMB == null) {
      if (!unknown) logger.warn(`[Recordist] booth warm: database free memory cannot be read (log missing or stale), carrying on without the check ${new Date().toISOString()}`)
    } else if (paused || unknown) {
      logger.info(`[Recordist] booth warm ${paused ? 'resumed' : 'memory check is back'} ${new Date().toISOString()}: database free memory ${freeMB} MB`)
    }
    unknown = freeMB == null
    paused = false
    return true
  }

  async function turn(reason) {
    if (warming) return
    warming = true
    const t0 = Date.now()
    let built = 0
    let tried = 0
    let skipped = 0
    let lastFree = null
    try {
      if (!room()) return // before the voice list too: that is a database read
      let leftOver = false
      for (const voiceId of await voiceIds()) {
        const held = ageOf(voiceId)
        if (held && (held.building || held.ageMs < refreshMs)) { skipped += 1; continue }
        if (catchingUp && tried >= CATCH_UP_PER_TURN) { leftOver = true; break }
        const t1 = Date.now()
        try {
          // In the one line scripts wait in too (cs #857·BD): never a warm build and a script's list at once.
          // The memory is read when the turn in that line comes, not when it was asked for.
          const went = await lane(async () => {
            if (!room()) return false
            lastFree = memory().freeMB
            await build(voiceId)
            return true
          })
          if (!went) { leftOver = true; break }
          built += 1
          logger.info(`[Recordist] booth warm ${voiceId} (${reason}${held ? `, copy ${Math.round(held.ageMs / 60000)} min old` : ', no copy'}): ${Date.now() - t1} ms, database free memory ${lastFree == null ? 'unknown' : `${lastFree} MB`} before it`)
        } catch (e) {
          logger.warn(`[Recordist] booth warm ${voiceId} failed: ${e.message}`)
        }
        tried += 1
      }
      if (!leftOver) catchingUp = false
    } catch (e) {
      logger.warn(`[Recordist] booth warm (${reason}) skipped: ${e.message}`)
    } finally {
      warming = false
      if (built) logger.info(`[Recordist] booth warm (${reason}) done: ${built} built, ${skipped} current, ${Date.now() - t0} ms${catchingUp ? `, catching up ${CATCH_UP_PER_TURN} a turn` : ''}`)
    }
  }

  return { turn }
}

module.exports = { createBoothWarmer, CATCH_UP_PER_TURN }
