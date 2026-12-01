/**
 * pod-declared-cast.cjs — A POD WHOSE OWN SPEAKER LIST CASTS IT, WHERE THE COURSE CAST IS SILENT.
 *
 * Aran, 2026-12-01 (health plan v2.1, decision d15): "We'll be recording south soon, the
 * necessary content needs to be in the recording booth for Eleri and Dan." The South health pod
 * (cym_s_for_eng:health, 438 lines, 23 scenes, held) was never cast: courses.voice_config.podCast
 * of cym_s_for_eng names only Pod 1's characters, and the one route that writes a pod cast
 * (PUT /api/production/:courseCode/pods/cast) needs a dashboard session — an agent is refused
 * ("Authentication required", job #457·U in October and again job #348·AN on 1 Dec). So its four
 * characters were `uncast` and reached nobody's booth.
 *
 * The pod already says who its characters are: listening_pods.speakers on cym_s_for_eng:health
 * declares Nurse Siân f, Doctor f, Wil Hughes m, GP Patient m (read live through GET
 * /api/pods/cym_s_for_eng/health, 1 Dec). Here that declaration is turned into a GENDER-ONLY
 * cast entry for those speakers, and the language policy names who carries each gender in the
 * course's own dialect (lineVoiceId): South f = Eleri (human_eleri_cym_s), South m = Dan
 * (human_dan_cym_s). The queue, the collapse, the take route's "is this your line" check and the
 * same-words propagation all read it through recordist-queue castEntryFor, so they cannot
 * disagree about whose line it is.
 *
 * WHAT IT NEVER DOES:
 *  - override a real cast. A speaker the course's podCast names keeps that entry; this is read
 *    only where the course cast has nothing for the speaker.
 *  - reach another pod. It is keyed by pod id; the North health pod (cym_n_for_eng:health) is
 *    cast in its own course row and is not listed here. A gender-only entry resolves in the
 *    COURSE's dialect, so a South line can only ever be a South voice's line and a South take can
 *    never be filed onto a North line (North and South never share clips, Tom).
 *  - write anything. Booth display and routing only; no cast row is saved.
 *
 * To retire it: once someone saves a real cast for these speakers on the dashboard, delete the
 * entry — the saved cast already wins, so deleting it changes nothing a reader sees.
 */
'use strict'

const DECLARED_POD_CASTS = {
  'cym_s_for_eng:health': {
    'Nurse Siân': 'f',
    Doctor: 'f',
    'Wil Hughes': 'm',
    'GP Patient': 'm',
  },
}

/** A gender-only cast entry for this pod's speaker, from the pod's own declaration, or null. */
function declaredCastEntry(podId, speaker, casts = DECLARED_POD_CASTS) {
  const pod = podId ? casts[podId] : null
  if (!pod || !speaker) return null
  const gender = pod[speaker] || pod[String(speaker).trim()]
  return gender ? { gender, declaredByPod: true } : null
}

module.exports = { DECLARED_POD_CASTS, declaredCastEntry }
