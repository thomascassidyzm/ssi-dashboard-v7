/**
 * Course Manager build-control state, as pure functions (job #482).
 *
 * The page used to start at jobStatus 'idle', which SHOWS "Start Course Builder" and HIDES
 * Stop — and nothing ever polled /api/build/status after the 2026 "eliminate ngrok polling"
 * change, so a reloaded page showed a running build as not running, and a second Start
 * spawned a second orchestrator (fry_for_eng, 28 Oct). The page now starts at 'checking'
 * and only leaves it when a status answer arrives.
 */

/** The job state the page should show after a /api/build/status answer. */
export function nextJobStatus(current, statusData) {
  if (current === 'stopping') return current // the Stop request settles this itself
  if (!statusData) return current // no answer: keep 'checking' until one arrives
  if (statusData.active) return statusData.build?.status === 'stalled' ? 'stuck' : 'running'
  if (statusData.paused) return 'paused'
  return 'idle'
}

/** Start / Stop buttons: shown, enabled, labelled. */
export function buildControls(jobStatus, { starting = false, canStart = true } = {}) {
  const checking = jobStatus === 'checking'
  return {
    start: {
      show: checking || ((jobStatus === 'idle' || jobStatus === 'paused') && canStart),
      disabled: checking || starting,
      label: starting ? 'Starting…' : jobStatus === 'paused' ? 'Resume now' : 'Start Course Builder',
    },
    stop: {
      show: checking || ['running', 'stuck', 'stopping', 'paused'].includes(jobStatus),
      disabled: checking || jobStatus === 'stopping',
      label: jobStatus === 'stopping' ? 'Stopping…' : jobStatus === 'paused' ? 'Cancel auto-resume' : 'Stop Job',
    },
  }
}

/** Badge text for states the page shows a badge for. */
export function statusBadgeText(jobStatus) {
  switch (jobStatus) {
    case 'checking': return 'Checking build status…'
    case 'running': return 'Building Course'
    case 'stopping': return 'Stopping...'
    case 'stuck': return 'Stuck'
    case 'paused': return 'Paused'
    default: return ''
  }
}

/**
 * The HELD stage for the Activity page (cs #794·AR): courses the supervisor has stopped
 * restarting, with the words it parked them on. `rows` are recent build-team build_jobs rows,
 * NEWEST FIRST. A course counts as held only when its newest row carries the park, so one that
 * has since been started again (newest row running, pending, or a later stop) never shows here.
 */
export function heldBuilds(rows = []) {
  const newest = new Map()
  for (const r of rows) if (r && r.course_code && !newest.has(r.course_code)) newest.set(r.course_code, r)
  const held = []
  for (const r of newest.values()) {
    const ar = r.metadata?.auto_resume
    if (!ar || ar.state !== 'parked') continue
    held.push({
      code: r.course_code,
      on: ar.parked_on || null,
      cause: ar.cause || 'the builder is not making progress',
      since: ar.parked_at || r.completed_at || null,
      seeds: r.metadata?.seeds_at_stop ?? r.seeds_completed ?? null,
      total: r.total_seeds || null,
    })
  }
  return held.sort((a, b) => Date.parse(b.since || 0) - Date.parse(a.since || 0))
}

/**
 * The allowance line for the Activity page (cs #794·AR link C): Kai's weekly Claude allowance —
 * used, left, when it resets — and what the build pacing does with it. `a` is the course
 * builder's allowance reading (lib/build-lanes.cjs allowanceCap). Empty when absent.
 */
export function allowanceLine(a, now = Date.now()) {
  if (!a) return ''
  const lanes = (n) => `${n} lane${n === 1 ? '' : 's'}`
  if (a.used_pct === null || a.used_pct === undefined) return `Kai's weekly allowance is unreadable, so builds use the box's ${lanes(a.box)}.`
  const r = Date.parse(a.resets_at)
  let reset = ''
  if (Number.isFinite(r)) {
    const h = Math.max(0, (r - now) / 3600e3)
    reset = h >= 48 ? ` Resets in ${Math.round(h / 24)} days.` : ` Resets in ${Math.round(h)} h.`
  }
  const share = a.share_pct === null || a.share_pct === undefined ? '' : `, the week so far is ${Math.round(a.share_pct)}%`
  const pace = a.pace === 'behind' ? `behind pace, so builds use all ${lanes(a.lanes)} the box allows`
    : a.pace === 'on pace' ? `on pace, so builds are held to ${lanes(a.lanes)}`
    : a.pace === 'ahead' ? 'ahead of pace, so builds run one at a time'
    : `pace unknown, so builds use ${lanes(a.lanes)}`
  return `Kai's weekly allowance: ${Math.round(a.used_pct)}% used, ${Math.round(a.left_pct)}% left${share} — ${pace}.${reset}`
}
