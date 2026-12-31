// The booth's "Problem" flag (Aran, 2026-12-04, cs #948) — the page's calls to
// /api/recording/problems (services/voice-engine/booth-problems-router.cjs).
//
// THE SPEAKER's two calls carry the booth's own credentials (the private-link key, or the session
// when there is one), exactly as every other booth call does. THE LIST's calls need a God admin
// session; the server decides, never this file.
import { recordingApiBase as apiBase, withBoothKey } from '@/services/recordingApi'
import { useAuth } from '@/composables/useAuth'

const BASE = '/api/recording/problems'

async function token() {
  try { return await useAuth().getAccessToken() } catch { return null }
}

async function call(method, url, body, signal) {
  const t = await token()
  const r = await fetch(url, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) {
    const e = new Error(data.error || `That did not work (${r.status}).`)
    e.status = r.status
    e.data = data
    throw e
  }
  return data
}

const voiceUrl = (voiceId, rest = '') => withBoothKey(`${apiBase()}${BASE}/voice/${encodeURIComponent(voiceId)}${rest}`, voiceId)

/** This booth's open flags: { <lineId>: { note, at } }. */
export const loadFlags = async (voiceId) => (await call('GET', voiceUrl(voiceId))).flags || {}

/** Flag a line, change its note, or (flagged:false) take the flag off. Answers { note, at } or null. */
export const setFlag = async (voiceId, lineId, body) =>
  (await call('PUT', voiceUrl(voiceId, `/line/${encodeURIComponent(lineId)}`), body)).flag || null

// ── The list (God admins) ───────────────────────────────────────────────────────────────────
export const listProblems = async () => (await call('GET', `${apiBase()}${BASE}/list`)).problems || []
/** Filed takes that only a plug-in mic's own distance line let through: [{ at, voiceId, text, voicedDb, url }]. */
export const listWorthAListen = async () => (await call('GET', `${apiBase()}${BASE}/worth-a-listen`)).marks || []
export const resolveProblem = (key, resolution = '') => call('POST', `${apiBase()}${BASE}/resolve`, { key, resolution })
export const readPodLine = (key) => call('POST', `${apiBase()}${BASE}/pod-line`, { key })
export const editPodLine = (key, edit, apply = false) => call('POST', `${apiBase()}${BASE}/pod-line/edit`, { key, ...edit, apply })

// ── A set-aside take that was listened to and accepted (cs #948; rules in set-aside-filing.js) ──
// Both answer { status, data } and never throw: a refusal is an ordinary answer here, and status 0 is no answer at all.
const answerOf = (p) => p.then((data) => ({ status: 200, data }), (e) => ({ status: e.status || 0, data: e.data || {} }))
const lineRoute = (voiceId, rest) => `${apiBase()}/api/recording/voice/${encodeURIComponent(voiceId)}/${rest}`
export const refileSetAside = (voiceId, { parkedId, okBy, okBasis }, timeoutMs) =>
  answerOf(call('POST', lineRoute(voiceId, 'parked/refile'), { parkedId, okBy, okBasis, dryRun: false }, AbortSignal.timeout?.(timeoutMs)))
/** The filed clip of a line, as the booth plays it: { audioId, url }. */
export const readFiledClip = (voiceId, lineId, timeoutMs) =>
  answerOf(call('GET', lineRoute(voiceId, `line/${encodeURIComponent(lineId)}/clip?json=1`), undefined, AbortSignal.timeout?.(timeoutMs)))

/** The quick notes a speaker can tap instead of typing. */
export const QUICK_NOTES = ['Wrong mutation', 'Typo', 'Wrong word', 'Sounds unnatural', 'English does not match']
