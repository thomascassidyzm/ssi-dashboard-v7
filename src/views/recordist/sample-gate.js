// THE SAMPLE GATE, booth side (Tom's ruling r-2026-10-31, job #428). OFF the recording chain.
//
// The room observes saved takes and pauses at the first-five boundary (job #80), before
// opening the next line. Review is an inline dialog; measurement and approval stay outside
// capture and upload. No review route, queue reload or synthetic Stop on an unread line.
//
// Every failure opens the gate: a read that fails, a build the page cannot name, a store that is
// down on approve. An artist is never stranded — Approve is theirs to tap, always.
// Server half: services/voice-engine/sample-gate.cjs.

/* global __RECORDER_BUILD__ */
export const SAMPLE_SIZE = 5 // was 10 (r-2026-10-31); 5 asked by Aran, approved by Tom 2026-11-03 (jobs #591, #599). Server half must match.

// The recorder build: a content hash of the capture + upload code, made in vite.config.js. It
// changes when that code changes and at no other deploy.
export const RECORDER_BUILD = typeof __RECORDER_BUILD__ !== 'undefined' ? __RECORDER_BUILD__ : 'unknown'

/** A recording pack (the setup check, the clone source) is itself a sample: never gated. */
export function gateAppliesTo(voiceId) {
  return !!voiceId && !String(voiceId).startsWith('pack-')
}

// THE PASS IS THE VOICE'S, ON THE SERVER (job #569). This tab also remembers it, keyed by voice
// and build, only so that an approval the store could not save (a network blip) is not asked
// again on the next reload in the same tab. The server record is what every other tab, device
// and incognito window reads; this memory is a fallback, never the record.
const PASSED_KEY = (voiceId, build) => `booth.samplePassed:${voiceId}:${build}`
export function rememberPassed(voiceId, build = RECORDER_BUILD, store = safeSession()) {
  try { store && store.setItem(PASSED_KEY(voiceId, build), '1') } catch { /* private mode */ }
}
export function passedInThisTab(voiceId, build = RECORDER_BUILD, store = safeSession()) {
  try { return !!(store && store.getItem(PASSED_KEY(voiceId, build))) } catch { return false }
}
function safeSession() {
  try { return typeof sessionStorage !== 'undefined' ? sessionStorage : null } catch { return null }
}

/** Is this session gated? Reads the voice's approved build; ANY failure answers false (open). */
export async function readSampleGate({ base, voiceId, build = RECORDER_BUILD, withKey = (u) => u, fetchImpl = fetch, session = safeSession() }) {
  if (!gateAppliesTo(voiceId) || !build || build === 'unknown') return { gated: false, size: SAMPLE_SIZE }
  if (passedInThisTab(voiceId, build, session)) return { gated: false, size: SAMPLE_SIZE }
  try {
    const res = await fetchImpl(withKey(`${base}/api/recording/voice/${encodeURIComponent(voiceId)}/sample-gate?build=${encodeURIComponent(build)}`, voiceId))
    if (!res.ok) return { gated: false, size: SAMPLE_SIZE }
    const body = await res.json()
    return { gated: body.needsSample === true, size: Number(body.sampleSize) > 0 ? Number(body.sampleSize) : SAMPLE_SIZE }
  } catch {
    return { gated: false, size: SAMPLE_SIZE }
  }
}

/**
 * Approve this build for this voice. Resolves true/false; the caller carries on either way.
 * Tries a few times (the store call is idempotent), and remembers the pass in this tab whatever
 * the store said, so a blip never re-asks on the next reload (job #569).
 */
export async function approveSampleGate({ base, voiceId, build = RECORDER_BUILD, withKey = (u) => u, fetchImpl = fetch, attempts = 3, waitMs = 800, session = safeSession() }) {
  rememberPassed(voiceId, build, session)
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetchImpl(withKey(`${base}/api/recording/voice/${encodeURIComponent(voiceId)}/sample-gate/approve`, voiceId), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ build, by: 'artist' }),
      })
      if (res.ok) return true
      if (res.status >= 400 && res.status < 500) return false // refused, not a blip: retrying cannot help
    } catch { /* network: try again */ }
    if (i < attempts - 1 && waitMs > 0) await new Promise((r) => setTimeout(r, waitMs * (i + 1)))
  }
  return false
}

/**
 * THE RELOAD WAITS FOR THE SAVE (job #574). Calls `release` once `save` has settled, or after
 * `capMs` if it never does, so a waiting new-build reload cannot cut the approval off mid-send
 * and a hung request cannot pin an old build for ever. Returns `save` unchanged.
 */
export function releaseWhenSettled(save, release, capMs = 15000, setTimeoutImpl = setTimeout) {
  let done = false
  const go = () => { if (!done) { done = true; release() } }
  Promise.resolve(save).then(go, go)
  setTimeoutImpl(go, capMs)
  return save
}

/**
 * LEAVING THE PAGE IS CARRYING ON TOO (Aran, 2026-11-03, job #574). A reload or a closed tab
 * while the check is showing used to save no answer, so the check came straight back. On
 * pagehide the booth sends the same approval with a request the browser finishes after the page
 * is gone: fetch keepalive (it keeps the JSON body the route reads), else sendBeacon. Synchronous,
 * fire and forget; it remembers the pass in this tab first, so a reload never asks again even if
 * the send is lost. Returns true when a send was queued.
 */
export function approveSampleGateOnUnload({ base, voiceId, build = RECORDER_BUILD, withKey = (u) => u, fetchImpl = typeof fetch !== 'undefined' ? fetch : null, beacon = typeof navigator !== 'undefined' && navigator.sendBeacon ? navigator.sendBeacon.bind(navigator) : null, session = safeSession() }) {
  rememberPassed(voiceId, build, session)
  const url = withKey(`${base}/api/recording/voice/${encodeURIComponent(voiceId)}/sample-gate/approve`, voiceId)
  const body = JSON.stringify({ build, by: 'artist' })
  try {
    if (fetchImpl) {
      fetchImpl(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body }).catch(() => {})
      return true
    }
  } catch { /* keepalive refused: try the beacon */ }
  try {
    if (beacon) return !!beacon(url, new Blob([body], { type: 'application/json' }))
  } catch { /* nothing more a closing page can do */ }
  return false
}

/**
 * The advisory sound check on ONE saved take (the bytes already on this device). Null when it
 * cannot say — an unmeasured take is shown unmeasured, never failed, and never blocks anything.
 */
export async function measureSampleTake({ base, voiceId, url, deviceClass = null, device = null, withKey = (u) => u, fetchImpl = fetch }) {
  if (!url) return null
  try {
    const blob = await (await fetchImpl(url)).blob()
    const form = new FormData()
    form.append('mimeType', blob.type || 'audio/webm')
    // The speaker's own baseline is kept per kind of device (cs #21·AO): say which this is.
    if (deviceClass) form.append('deviceClass', deviceClass)
    // The mic record (micLabel): a plug-in mic opened raw is judged on the raw lines (cs #907).
    if (device) form.append('device', device)
    form.append('audio', blob, 'take')
    const res = await fetchImpl(withKey(`${base}/api/recording/voice/${encodeURIComponent(voiceId)}/sample-gate/measure`, voiceId), { method: 'POST', body: form })
    if (!res.ok) return null
    return await res.json()
  } catch { return null }
}

// THE SERIES WAITS ON THE NUMBERS, NOT ONLY THE EAR (cs #21·AO, Tom 2 Dec). Catrin passed her five
// because "they sounded ok on her speakers"; the measured check said otherwise and was only advice.
// So when this many of the measured sample takes are flagged (by the setup check's own lines, or by
// the speaker's own sound on this kind of device), "carry on" is not offered: only Redo. Two, not
// one, so a single cough or a door never holds a session (the setup check's RECURS_MIN_TAKES).
export const SAMPLE_BLOCK_MIN_FLAGGED = 2

/** Is this check flagged only against the speaker's own baseline (no setup-check line crossed)? Pure. */
export function ownBaselineOnly(check) {
  const flags = check && Array.isArray(check.flags) ? check.flags : null
  return !!flags && flags.length > 0 && flags.every((f) => f === 'below_usual')
}

/** Does any measured take carry a warning (shown, never blocking on its own)? Pure. */
export function sampleHasWarnings(checks) {
  return Object.values(checks || {}).some((c) => c && c.measured && Array.isArray(c.hints) && c.hints.length)
}

/** Why the series may not start, in plain words, or null. Pure. checks: { [id]: { measured, hints } } */
export function sampleBlockReason(checks, total) {
  const measured = Object.values(checks || {}).filter((c) => c && c.measured)
  // Only the setup check's own lines hold the series. A take flagged ONLY against the speaker's own
  // usual sound (below_usual) is a warning, never a wall (cs #929, Aran 4 Dec 12:13Z: three raw Snowball
  // takes held his session with no way on): the review shows it and offers "Carry on anyway".
  const flagged = measured.filter((c) => Array.isArray(c.hints) && c.hints.length && !ownBaselineOnly(c))
  if (flagged.length < SAMPLE_BLOCK_MIN_FLAGGED) return null
  const counts = new Map()
  for (const c of flagged) for (const h of c.hints) counts.set(h, (counts.get(h) || 0) + 1)
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
  // Advice, never a wall (cs #965·AO): "Carry on anyway" is always beside Redo these.
  return `${flagged.length} of your ${total || measured.length} takes don't sound right yet. ${top} Then tap Redo these, or Carry on anyway if you're happy with how they sound.`
}
