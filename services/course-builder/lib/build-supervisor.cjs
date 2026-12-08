'use strict'
/**
 * THE BUILD SUPERVISOR (cs #794·AR, link B) — pure policy, so the whole thing is one readable file.
 *
 * WHY. Kai: "Every time I've tried it keeps getting blocked, or it just runs super slowly and does almost
 * nothing if I don't check in." Popty's auto-resume restarts a usage-limit stop and a mid-course stop THAT
 * MADE PROGRESS; before this module a zero-progress exit was left at "Press Start", nothing noticed a builder
 * that was alive but stuck, and nothing said in words why a course was not moving (Slovak sat at 665/668 for a
 * day on three held phrase sets). That policy lived in a separate works manager with its own timer, state file
 * and page; it now lives here and runs inside the per-minute autoResumeTick, on build_jobs rows.
 *
 *   running, builder alive, no new seed for STALL_MS of OBSERVED time  → stop it and restart (stop_reason 'stuck')
 *   stopped mid-course having built nothing                            → restart after a backoff
 *   BACKOFF_MS exhausted and still no seed                             → park on 'restarts', in words
 *   nothing left but seeds whose phrase set is held for review         → park on 'holds', and un-park itself
 *                                                                        when one of them is freed
 *
 * OBSERVED time, never wall clock: the caller floors every progress clock at the moment this process started
 * watching, so a Popty restart or the 02:00Z vacuum freeze never reads as a stuck builder; and a run whose
 * heartbeat has gone stale (the 30 s manager loop is not stamping) is not judged at all.
 *
 * A park is written to build_jobs.metadata.auto_resume as { state: 'parked', … }: nothing else treats that as
 * due, describeStop says it, /jobs shows it, and pressing Start clears it through cancelScheduledResumes.
 */

const MIN = 60 * 1000
const STALL_MS = 120 * MIN
const BACKOFF_MS = [2 * MIN, 10 * MIN, 30 * MIN]
const MAX_FRUITLESS_RESTARTS = BACKOFF_MS.length
const HOLD_RECHECK_MS = 30 * MIN
// checkBuilds stamps last_heartbeat every 30 s on every running row. Stale means nobody is watching this
// build, so its progress clock is not evidence of anything.
const HEARTBEAT_STALE_MS = 10 * MIN

const ago = (ms) => (ms < 90 * MIN ? `${Math.round(ms / MIN)} min` : `${(ms / 3600e3).toFixed(1)} h`)

/** The words a course parked on held phrase sets shows. */
function holdsCause(held) {
  const list = held.slice(0, 8).join(', ') + (held.length > 8 ? ` and ${held.length - 8} more` : '')
  return `${held.length} seed${held.length === 1 ? '' : 's'} left, every one waiting on a phrase set held for review (seed${held.length === 1 ? '' : 's'} ${list}). A restart cannot pass a hold: a person has to review them.`
}

/** How many runs in a row have added no seed, after this one. */
function fruitlessAfter(job, { madeProgress }) {
  return madeProgress ? 0 : (job.metadata?.fruitless || 0) + 1
}

/**
 * Is this running builder stuck? `job` is a build_jobs row; `observingSince` is when this process started
 * watching (ms). Returns { stalled, cause, why } — `why` names the reason we are NOT judging it.
 */
function stallVerdict(job, { now = Date.now(), observingSince = 0 } = {}) {
  if (job.stop_requested) return { stalled: false, why: 'a stop is already in flight' }
  const beat = Date.parse(job.last_heartbeat || 0) || 0
  if (!beat || now - beat > HEARTBEAT_STALE_MS) return { stalled: false, why: 'the heartbeat is stale: nothing is observing this build' }
  const progressed = Date.parse(job.last_progress_at || job.started_at || 0) || 0
  if (!progressed) return { stalled: false, why: 'no progress clock on the row' }
  const since = Math.max(progressed, observingSince)
  const idle = now - since
  if (idle < STALL_MS) return { stalled: false, why: null, idleMs: idle }
  const at = job.seeds_completed ?? 0
  const total = job.total_seeds || 0
  return { stalled: true, idleMs: idle, cause: `no new seed for ${ago(idle)} with the builder still alive at seed ${at}${total ? ` of ${total}` : ''}` }
}

/**
 * What to do with a mid-course stop (ended_early / background_kill / process_gone / stuck). Pure: the holds
 * question needs database reads, so it is asked later, when the restart comes due (holdsVerdict).
 * Returns the auto_resume block to store, or null when nothing should restart it.
 */
function restartDecision(job, outcome, now = new Date()) {
  const m = job.metadata || {}
  const madeProgress = (m.seeds_at_stop ?? 0) > (m.seeds_at_start ?? Infinity)
  const fruitless = fruitlessAfter(job, { madeProgress })
  const base = { switch_account: false, exclude: [], reason: outcome.stop_reason, fruitless, decided_at: now.toISOString() }
  if (madeProgress) return { ...base, state: 'scheduled', at: new Date(now.getTime() + MIN).toISOString() }
  if (fruitless > MAX_FRUITLESS_RESTARTS) {
    const why = m.stall_cause || outcome.detail || outcome.stop_reason || 'the builder keeps stopping'
    const at = m.seeds_at_stop ?? 0
    return { ...base, state: 'parked', parked_on: 'restarts', parked_at: now.toISOString(),
      cause: `${MAX_FRUITLESS_RESTARTS} restarts in a row added no seed (stuck at ${at}${job.total_seeds ? ` of ${job.total_seeds}` : ''}). Last stop: ${why}` }
  }
  return { ...base, state: 'scheduled', at: new Date(now.getTime() + BACKOFF_MS[Math.min(fruitless - 1, BACKOFF_MS.length - 1)]).toISOString() }
}

/**
 * Should the course park instead of restarting? Asked only once a restart has already added nothing: a builder
 * CAN pass a held seed by re-designing its LEGO (glg and hin did, 8 Dec), so holds never block a first try —
 * but when a fresh builder has had its chance and every seed left is still held, another restart cannot move it.
 *   remaining: seed numbers not yet built;  held: seed numbers with a phrase set held for review
 */
function holdsVerdict({ remaining = [], held = [] } = {}) {
  const heldSet = new Set(held.map(Number))
  const stillHeld = remaining.map(Number).filter((s) => heldSet.has(s))
  const free = remaining.map(Number).filter((s) => !heldSet.has(s))
  if (!remaining.length || free.length) return { park: false, free }
  return { park: true, free, cause: holdsCause(stillHeld) }
}

/** Is it time to look again at a course parked on holds? */
function dueForHoldRecheck(ar, now = Date.now()) {
  if (!ar || ar.state !== 'parked' || ar.parked_on !== 'holds') return false
  return now - (Date.parse(ar.hold_checked_at || ar.parked_at || 0) || 0) >= HOLD_RECHECK_MS
}

module.exports = {
  MIN, STALL_MS, BACKOFF_MS, MAX_FRUITLESS_RESTARTS, HOLD_RECHECK_MS, HEARTBEAT_STALE_MS,
  ago, holdsCause, fruitlessAfter, stallVerdict, restartDecision, holdsVerdict, dueForHoldRecheck,
}
