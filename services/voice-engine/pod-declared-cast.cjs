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
 *  - reach another pod. It is keyed by pod id; the North health pod's Doctor and GP Patient are
 *    cast in the course row (its recast nurse and patient are listed here, cs #864·AN). A gender-only entry resolves in the
 *    COURSE's dialect, so a South line can only ever be a South voice's line and a South take can
 *    never be filed onto a North line (North and South never share clips, Tom).
 *  - write anything. Booth display and routing only; no cast row is saved.
 *
 * To retire it: once someone saves a real cast for these speakers on the dashboard, delete the
 * entry — the saved cast already wins, so deleting it changes nothing a reader sees.
 */
'use strict'

const DECLARED_POD_CASTS = {
  // POD 2, NORTH (job #387·AN): Aran's casting on the #373·AN review page, accepted whole 2026-12-01 17:30Z. Every role is its
  // OWN key even where two share one voice (Beth shares Catrin with Anna for now; the unnamed roles likewise), so moving one
  // to a second voice later is a saved cast for that one speaker, no line touched. f resolves to Catrin, m to Aran (North).
  // Anna, James and the Narrator are already cast on the course by Pod 1 (Catrin / Aran / Aran); that cast wins, and agrees.
  'cym_n_for_eng:pod-2': {
    Anna: 'f', Beth: 'f', Newsreader: 'f', Villager: 'f', Councillor: 'f', Resident: 'f',
    James: 'm', Presenter: 'm', Forecaster: 'm', Reporter: 'm', 'Shop Owner': 'm', Narrator: 'm',
  },
  // POD 3, NORTH AND SOUTH (cs #947·AO): ten two-person scenes, one woman and one man in each (Aran's English source
  // 2026-12-01, Welsh names by #378·AN; Sam became Huw). Text approved by Aran 2026-12-04 13:00Z. f → Catrin, m → Aran on
  // North; f → Eleri, m → Dan on South (the course dialect decides). Anna and James keep their names and their Pod 1 cast.
  'cym_n_for_eng:pod-3': {
    Lowri: 'f', Nia: 'f', Heledd: 'f', Elin: 'f', Cerys: 'f', Mared: 'f', Gwen: 'f', Anna: 'f', Sioned: 'f', Mair: 'f',
    Dafydd: 'm', Gareth: 'm', Huw: 'm', Rhys: 'm', Ifan: 'm', Owain: 'm', Meirion: 'm', James: 'm', Dewi: 'm', Iwan: 'm',
  },
  'cym_s_for_eng:pod-3': {
    Lowri: 'f', Nia: 'f', Heledd: 'f', Elin: 'f', Cerys: 'f', Mared: 'f', Gwen: 'f', Anna: 'f', Sioned: 'f', Mair: 'f',
    Dafydd: 'm', Gareth: 'm', Huw: 'm', Rhys: 'm', Ifan: 'm', Owain: 'm', Meirion: 'm', James: 'm', Dewi: 'm', Iwan: 'm',
  },
  // THE HEALTH PODS, RECAST (cs #864·AN). Aran, 2026-12-02: "Let's make the nurse a man, and the doctor a woman - that's
  // less stereotyped", then "Y" to "Make the patient Wil a woman too (Gwen Hughes), with the nurse Nyrs Rhys?". So scenes
  // 1-12 are Nyrs Rhys (m) and Gwen Hughes (f), scenes 13-23 the Doctor (f) and the GP Patient (m): one man and one woman
  // in every scene. The lines were relabelled by pod.cast.set on both pods (edit door, same job).
  // NORTH: the course cast (courses.voice_config.podCast) still names the OLD labels, Nurse Siân = Catrin and Wil Hughes =
  // Aran (job #992, Sept). No Popty route lets an agent read that cast, and pod.cast.set replaces it only whole, so it was
  // left as it was; no line carries those labels any more, and the NEW labels, which it does not name, are cast here.
  // Doctor and GP Patient stay with the course cast (Catrin / Aran), which already agrees. f → Catrin, m → Aran (North).
  'cym_n_for_eng:health': {
    'Nyrs Rhys': 'm',
    'Gwen Hughes': 'f',
  },
  // SOUTH: f → Eleri, m → Dan. The old labels stay listed until the relabel is applied, then match no line.
  'cym_s_for_eng:health': {
    'Nyrs Rhys': 'm',
    'Gwen Hughes': 'f',
    Doctor: 'f',
    'GP Patient': 'm',
    'Nurse Siân': 'f',
    'Wil Hughes': 'm',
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
