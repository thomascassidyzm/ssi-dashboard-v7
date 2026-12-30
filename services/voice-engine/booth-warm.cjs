/**
 * booth-warm.cjs — AFTER A RESTART, build the booth lists that have no usable copy, one at a time, and
 * only while the live database has memory to spare (cs #961·BD).
 *
 * It ran every five minutes until cs #450 (Tom, 2026-12-30: nothing is re-read on a clock) and rebuilt
 * every cast voice's list hourly. It now runs once, after boot, and the caller says which lists are due.
 *
 * Before EACH booth it reads the memory log with the same floor as the phrase cover
 * (services/shared/db-memory-floor.cjs; no database read). LOW: it ends there, and a list not built is
 * built when somebody opens it. UNREADABLE (log missing or stale): it carries on, as the phrase cover does.
 *
 * A person opening a booth calls homeQueueFor directly and never waits for any of this.
 */
'use strict'
const { dbFreeMemory, FLOOR_MB } = require('../shared/db-memory-floor.cjs')

/**
 * @param voiceIds  () => the voices to look at
 * @param ageOf     (voiceId) => {ageMs, sinceMs, building} | null, the held copy
 * @param due       (voiceId, held) => must this list be built?
 * @param build     async (voiceId) => void, one booth's copy
 * @param lane      the one line background reads wait in (db-load-gate backgroundLane)
 */
function createBoothWarmer({ voiceIds, ageOf, due, build, lane, logger = console, memory = dbFreeMemory }) {
  async function afterBoot() {
    const t0 = Date.now()
    let built = 0
    let current = 0
    for (const voiceId of voiceIds()) {
      const held = ageOf(voiceId)
      if ((held && held.building) || !due(voiceId, held)) { current += 1; continue }
      const t1 = Date.now()
      try {
        // In the one line scripts wait in too (cs #857·BD): never a warm build and a script's list at once.
        // The memory is read when the turn in that line comes, not when it was asked for.
        const free = await lane(async () => {
          const { freeMB, low } = memory()
          if (!low) await build(voiceId)
          return { freeMB, low }
        })
        if (free.low) {
          logger.warn(`[Recordist] booth warm stopped ${new Date().toISOString()}: database free memory ${free.freeMB} MB, floor ${FLOOR_MB}; the rest are built when opened`)
          break
        }
        built += 1
        logger.info(`[Recordist] booth warm ${voiceId} (${held ? 'a take was saved after its copy' : 'no copy'}): ${Date.now() - t1} ms, database free memory ${free.freeMB == null ? 'unknown' : `${free.freeMB} MB`} before it`)
      } catch (e) {
        logger.warn(`[Recordist] booth warm ${voiceId} failed: ${e.message}`)
      }
    }
    logger.info(`[Recordist] booth warm after boot: ${built} built, ${current} needed nothing, ${Date.now() - t0} ms`)
  }

  return { afterBoot }
}

module.exports = { createBoothWarmer }
