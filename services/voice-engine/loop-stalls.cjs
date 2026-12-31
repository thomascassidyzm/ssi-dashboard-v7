/**
 * loop-stalls.cjs — HOW LONG THE API PROCESS WAS FROZEN while a booth request was in hand (cs #948).
 *
 * The API is one Node process: while any code computes without a pause, every take waits. That was the cause of slow
 * booth takes twice (cs #936 a git pull, cs #948 the pin list) and neither showed in the take's own stage times, which
 * only say that every stage was slow. A 100 ms timer's lateness is the freeze; the take and lines logs carry it.
 */
'use strict'

const STEP_MS = 100
const MIN_STALL_MS = 100 // ordinary lateness is not a stall

function createLoopStalls({ stepMs = STEP_MS, minStallMs = MIN_STALL_MS, now = () => Date.now() } = {}) {
  let last = now()
  let timer = null
  const open = new Set()
  function note(at) {
    const late = at - last - stepMs
    if (late < minStallMs) return
    for (const w of open) {
      const ms = Math.min(late, at - w.from) // a freeze already under way when the watch began counts from then
      w.total += ms
      w.max = Math.max(w.max, ms)
    }
  }
  function tick() { const at = now(); note(at); last = at }
  /** Start watching; the returned function stops and answers { total, max } in ms. The timer runs only while watched. */
  function watch() {
    if (!timer) { last = now(); timer = setInterval(tick, stepMs); if (timer.unref) timer.unref() }
    const w = { from: now(), total: 0, max: 0 }
    open.add(w)
    return () => {
      if (open.has(w)) {
        tick() // a freeze that has just ended has not been seen by the timer yet
        open.delete(w)
        if (!open.size) { clearInterval(timer); timer = null }
      }
      return { total: w.total, max: w.max }
    }
  }
  return { watch, tick }
}

module.exports = { createLoopStalls }
