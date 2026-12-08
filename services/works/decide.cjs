'use strict'
/**
 * THE WORKS MANAGER'S DECISIONS (cs #794·AR) — pure, so the whole policy is one readable function and a test.
 *
 * WHY. Kai: "Every time I've tried it keeps getting blocked, or it just runs super slowly and does almost nothing
 * if I don't check in." Popty's own auto-resume (routes/build.cjs) restarts a usage-limit stop and a mid-course
 * stop THAT MADE PROGRESS; a zero-progress exit is left at "Press Start", nothing notices a builder that is alive
 * but stuck, nothing feeds the next course, and nothing says in words why a course is not moving. This module
 * decides, per queued course, what one tick does. tools/works/works.cjs observes (Popty HTTP only) and acts.
 *
 * ONE ITEM = one course built to its seed total. Step X of N = seeds done of seeds total. The queue resumes from
 * the course's own state (the builder carries on from the last submitted seed), never from scratch.
 *
 *   waiting  → start when a pace slot is free
 *   running  → leave alone while the builder moves; STALLED (alive, no new seed for STALL_MS of observed time)
 *              → stop it, then restart; DEAD (no builder, not queued, no Popty auto-resume pending) → restart
 *              after backoff; restarts that add no seed count up, and the third parks the course
 *   parked   → a plain-language cause; Kai presses Try again. A course parked on HELD PHRASE SETS (every seed
 *              left is waiting for a person to review its phrase set — a restart cannot pass a hold) un-parks by
 *              itself when a seed left is no longer held.
 *   done     → seeds done = seeds total
 *
 * Stalls are measured in OBSERVED time, never a wall-clock cap: the caller shifts the progress clocks forward
 * across any gap between ticks (a Popty restart, the 02:00Z vacuum freeze), so a frozen box never reads as a
 * stuck builder, and a tick that cannot reach Popty decides nothing at all.
 */

const MIN = 60 * 1000
const STALL_MS = 120 * MIN
const BACKOFF_MS = [2 * MIN, 10 * MIN, 30 * MIN]
const MAX_FRUITLESS_RESTARTS = 3
const HOLD_RECHECK_MS = 30 * MIN

const ago = (ms) => (ms < 90 * MIN ? `${Math.round(ms / MIN)} min` : `${(ms / 3600e3).toFixed(1)} h`)

/** The words a parked-on-holds course shows Kai. */
function holdsCause(held) {
  const list = held.slice(0, 8).join(', ') + (held.length > 8 ? ` and ${held.length - 8} more` : '')
  return `${held.length} seed${held.length === 1 ? '' : 's'} left, every one waiting on a phrase set held for review (seed${held.length === 1 ? '' : 's'} ${list}). A restart cannot pass a hold: a person has to review them.`
}

/**
 * One item, one tick.
 *   item: { course, state, seeds, total, lastProgressAt, restarts, nextTryAt, cause, stopping, parkedOn }
 *   obs:  { status } from GET /build/status, plus { remaining: [seed...], held: [seed...] } when the caller looked
 *         (the caller looks only when decide asks via needsGrid, because the seed grid is five reads)
 *   ctx:  { now, slotFree }
 * Returns { item (new), action: null | 'start' | 'stop' | 'look', note }.
 */
function decide(item, obs, { now, slotFree = false } = {}) {
  const it = { ...item }
  const st = obs.status || {}
  const done = Number(st.progress?.completed ?? it.seeds ?? 0)
  const total = Number(st.progress?.total || it.total || 0)
  const out = (action, note) => ({ item: it, action, note })
  if (total) it.total = total

  // Progress resets every clock and every count: a restart that adds seeds was not a failure.
  if (done > (it.seeds ?? -1)) {
    if (it.seeds != null && done > it.seeds) it.lastSeedAt = now
    it.seeds = done; it.lastProgressAt = now; it.restarts = 0; it.nextTryAt = null
  }
  if (it.lastProgressAt == null) it.lastProgressAt = now

  if (total && done >= total || st.progress?.isComplete) {
    if (it.state !== 'done') { it.state = 'done'; it.cause = null; it.doneAt = now; return out(null, `${it.course} complete (${done}/${total})`) }
    return out(null, null)
  }
  if (it.state === 'done') { it.state = 'running'; it.cause = null } // the total grew: carry on

  if (it.state === 'parked') {
    if (it.parkedOn !== 'holds') return out(null, null)
    if (obs.remaining) {
      const free = obs.remaining.filter((s) => !(obs.held || []).includes(s))
      it.holdCheckedAt = now
      if (free.length) {
        it.state = 'running'; it.parkedOn = null; it.cause = null; it.restarts = 0; it.nextTryAt = null; it.lastProgressAt = now
        return out('start', `${it.course}: ${free.length} seed(s) no longer held — restarting`)
      }
      it.cause = holdsCause(obs.remaining)
      return out(null, null)
    }
    return out(now - (it.holdCheckedAt || 0) >= HOLD_RECHECK_MS ? 'look' : null, null)
  }

  if (it.state === 'waiting') {
    if (st.active || st.queued) { it.state = 'running'; return out(null, `${it.course} already building — adopted`) }
    if (!slotFree) return out(null, null)
    it.state = 'running'; it.lastProgressAt = now; it.restarts = 0
    return out('start', `${it.course}: started (${done}/${total})`)
  }

  // running
  if (st.active) {
    it.stopping = false
    if (now - it.lastProgressAt >= STALL_MS) {
      it.cause = `no new seed for ${ago(now - it.lastProgressAt)} with the builder still alive at seed ${done}`
      it.lastProgressAt = now // the restart gets its own full window
      it.nextTryAt = now + BACKOFF_MS[0]
      it.stopping = true
      return out('stop', `${it.course}: stalled — ${it.cause}; stopping it to restart`)
    }
    return out(null, null)
  }
  if (st.queued) return out(null, null) // waiting for a build lane inside Popty: that is progress-neutral
  const ar = st.last_stop?.auto_resume
  if (ar && (ar.state === 'scheduled' || ar.state === 'starting' || ar.state === 'queued')) {
    it.cause = st.last_stop?.message || null
    return out(null, null) // Popty's own resume is pending (usage limit, account switch): let it
  }

  // No builder, and at least one restart already added nothing: look at what is left. A builder CAN pass a held
  // seed by re-designing its LEGO (glg and hin did, 8 Dec), so holds never block a first try — but when a fresh
  // builder has had its chance and every seed left is still held, another restart cannot move it (Slovak
  // 665/668, 7 Dec: seeds 566, 650, 653 held; it sat at "Press Start" for a day). Park it in words.
  if ((it.restarts || 0) >= 1) {
    if (!obs.remaining) return out('look', null)
    const free = obs.remaining.filter((s) => !(obs.held || []).includes(s))
    if (obs.remaining.length && !free.length) {
      it.state = 'parked'; it.parkedOn = 'holds'; it.holdCheckedAt = now; it.cause = holdsCause(obs.remaining)
      return out(null, `${it.course}: parked — ${it.cause}`)
    }
  }
  if ((it.restarts || 0) >= MAX_FRUITLESS_RESTARTS) {
    const why = st.last_stop?.message || it.cause || 'the builder keeps stopping'
    it.state = 'parked'; it.parkedOn = 'restarts'
    it.cause = `${MAX_FRUITLESS_RESTARTS} restarts in a row added no seed (stuck at ${done} of ${total}). Last stop: ${why}`
    return out(null, `${it.course}: parked — ${it.cause}`)
  }
  if (it.nextTryAt && now < it.nextTryAt) return out(null, null)
  it.cause = st.last_stop?.message || it.cause || null
  it.restarts = (it.restarts || 0) + 1
  it.nextTryAt = now + BACKOFF_MS[Math.min(it.restarts, BACKOFF_MS.length - 1)]
  it.lastRestartAt = now
  it.lastProgressAt = now
  return out('start', `${it.course}: restart ${it.restarts} at ${done}/${total}${it.cause ? ` (${it.cause})` : ''}`)
}

/** Shift every progress clock forward across a gap the runner did not observe (freeze, restart, timer off). */
function bridgeGap(items, gapMs) {
  if (!(gapMs > 0)) return items
  return items.map((it) => ({
    ...it,
    lastProgressAt: it.lastProgressAt != null ? it.lastProgressAt + gapMs : it.lastProgressAt,
    nextTryAt: it.nextTryAt != null ? it.nextTryAt + gapMs : it.nextTryAt,
  }))
}

module.exports = { decide, bridgeGap, holdsCause, STALL_MS, BACKOFF_MS, MAX_FRUITLESS_RESTARTS, HOLD_RECHECK_MS }
