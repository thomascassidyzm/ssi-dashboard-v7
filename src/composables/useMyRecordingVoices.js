import { ref, watch } from 'vue'
import { useAuth } from './useAuth'
import { recordingApiBase as apiBase, rememberBoothKey } from '@/services/recordingApi'

/**
 * Which recording voices does the signed-in login hold? The SAME answer /my-recording and the
 * booth's language tabs use (GET /api/recording/mine: dashboard_users.voice_id ∪
 * language_recording_policy voices by email, job #392) — asked once per login, so the navbar's
 * Recording link (job #411) shows for exactly the people that door would open a booth for.
 * Nobody signed in, or no voice: an empty list, and no link.
 *
 * DRAWN FROM THE LAST ANSWER, THEN RECONCILED (cs #910·AO, Aran 2026-12-04: "it takes a while for
 * the recording tab to show"). The link used to wait for sign-in AND a /mine round-trip on every
 * load. The last answer for THIS email is kept in localStorage and shown at once; the live answer
 * then replaces it. A definitive answer (200, or 401/403) always wins, so someone whose voice was
 * removed sees the link only until /mine returns. A network failure keeps the remembered list —
 * the link is only a pointer; the booth itself still checks access.
 */
const voices = ref([])
let askedFor = null
const CACHE_KEY = 'popty:my-recording-voices'

function readCached(email) {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null')
    return raw && raw.email === email && Array.isArray(raw.voices) ? raw.voices : []
  } catch { return [] }
}
function writeCached(email, list) {
  try {
    if (email && list.length) localStorage.setItem(CACHE_KEY, JSON.stringify({ email, voices: list }))
    else localStorage.removeItem(CACHE_KEY)
  } catch { /* private mode: no memory, the live answer still arrives */ }
}

export function useMyRecordingVoices() {
  const { isAuthenticated, user, getAccessToken } = useAuth()
  watch(() => (isAuthenticated.value ? user.value?.email || null : null), async (email) => {
    if (email === askedFor) return
    askedFor = email
    voices.value = email ? readCached(email) : []
    if (!email) return
    try {
      const token = await getAccessToken()
      const res = await fetch(`${apiBase()}/api/recording/mine`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      })
      if (askedFor !== email) return
      if (res.status === 401 || res.status === 403) { voices.value = []; writeCached(email, []); return }
      if (!res.ok) return
      const data = await res.json()
      if (askedFor !== email) return
      const list = Array.isArray(data.voices) ? data.voices : []
      for (const v of list) if (v.boothKey) rememberBoothKey(v.voiceId, v.boothKey)
      voices.value = list
      writeCached(email, list)
    } catch { /* unreachable: keep what we remembered; without it the link simply is not shown */ }
  }, { immediate: true })
  return { voices }
}
