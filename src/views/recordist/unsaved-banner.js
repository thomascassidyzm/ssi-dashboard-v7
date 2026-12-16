// THE RED "NOT SAVED" BANNER (cs #436, Kai 2026-12-16). Kai's rule: a recording is safe ONLY once it is
// stored on our server; a device or browser copy never counts (a private tab lost ~1,500 of Dan's takes
// on 9 Dec, and from 15 Dec 16:01Z every take 500'd for a day while Dan's booth retried silently).
// Pure: the booth feeds it the live queue state and a clock; it says what the top banner shows.

export const GREEN_MS = 5000

/**
 * Next banner state. `prev` is { trouble, greenUntil }. Trouble starts on the first failed upload
 * (non-2xx, network error, abort) or on opening with takes carried over from an earlier session,
 * and lasts until every pending take has a stored reply (pendingCount 0) — then green for GREEN_MS.
 */
export function nextUnsavedState(prev, { failed = false, carriedOver = 0, pendingCount = 0, now = Date.now() } = {}) {
  const p = prev || { trouble: false, greenUntil: 0 }
  let trouble = p.trouble || ((failed || carriedOver > 0) && pendingCount > 0)
  let greenUntil = p.greenUntil
  if (trouble && pendingCount === 0) { trouble = false; greenUntil = now + GREEN_MS }
  if (trouble) greenUntil = 0
  return { trouble, greenUntil }
}

/** What to show: { kind: 'red'|'green', head, detail } or null. */
export function unsavedBanner(state, { pendingCount = 0, now = Date.now() } = {}) {
  if (state && state.trouble && pendingCount > 0) {
    return {
      kind: 'red',
      head: `${pendingCount} ${pendingCount === 1 ? 'recording' : 'recordings'} NOT saved to the server yet.`,
      detail: "Keep this tab open, don't log out or clear your browser, and contact Kai.",
    }
  }
  if (state && state.greenUntil > now) return { kind: 'green', head: 'All recordings saved', detail: '' }
  return null
}

export const STORAGE_WARNING = 'This browser may not keep unsent recordings; recordings are only safe once saved.'

/**
 * Will this browser keep unsent takes? Resolves true when the booth should warn: storage.persisted()
 * answers false, the take shelf is not persistent, or the private-browsing probe fired.
 */
export async function storageMayNotKeep({ nav = (typeof navigator !== 'undefined' ? navigator : undefined), ephemeral = false, persistent = true } = {}) {
  if (ephemeral || !persistent) return true
  try {
    const st = nav && nav.storage
    if (!st || typeof st.persisted !== 'function') return false
    return (await st.persisted()) === false
  } catch { return false }
}
