/**
 * ONE-OFF ADOPT EXCEPTION — r-2026-10-28 deu_at Tamara 732.
 *
 * Tom's job #748 rule stands: "test recordings never get connected to a live course". adoptS3Key accepts only a
 * mastered/<UUID>.mp3 key phase8 wrote (paid-write.isAdoptableKey), and every repoint path refuses a trial/ key
 * (audio-trial-mode.assertNotTrial). On 2026-10-28 Kai approved (17:30Z) and Tom said YES (~17:52Z, relayed by his
 * Watson) to ONE exception: exactly the 732 hand-checked Tamara trial clips listed in
 * adopt-exception-r-2026-10-28-deu-at-tamara-732.json, into deu_at_for_eng target1, stored at NATURAL speed (the
 * evening correction: the app applies speed at run-time, so nothing is baked in). Kai 18:28Z extended it to 737: the
 * five he first excluded (hoiten, mitm, rotn, gebn, gmoant) as their variant-D re-tries from job #51·AA — the file
 * keeps its 732 name so the ruling string stays the one already stamped on the adopted clips.
 *
 * This is an ALLOW-LIST, not a trial-key path. A key is adoptable here only if it is on the list AND the request is
 * for that list's course, role, voice and that key's exact words. Everything else is still BAD_ADOPT_KEY. The adopt
 * itself never files the trial object: phase8 copies it, stores the result as a fresh mastered/<UUID>.mp3, and files
 * THAT — so no course_audio row ever points under trial/, and assertNotTrial keeps guarding every other path.
 *
 * SECOND ENTRY — the two Welsh listening cues in Catrin's voice (cs #869). One take goes to several courses (courseCodes), each
 * clip carries its own role, and `approved: null` means Tom has not said yes yet: a dry run answers, a real adopt is refused.
 * An entry with no `approved` field at all (Tamara) was approved before it was written.
 */
const tamara732 = require('./adopt-exception-r-2026-10-28-deu-at-tamara-732.json')
const welshCues869 = require('./adopt-exception-welsh-listening-cues-869.json')

const EXCEPTIONS = [tamara732, welshCues869]

/** The exception (and the listed clip) covering this key, or null. */
function exceptionFor(s3Key) {
  const k = String(s3Key || '')
  for (const ex of EXCEPTIONS) {
    const clip = ex.clips.find(c => c.key === k)
    if (clip) return { ruling: ex.ruling, courseCode: ex.courseCode, courseCodes: ex.courseCodes || [ex.courseCode], role: clip.role || ex.role, voiceId: ex.voiceId, speed: ex.speed, pending: ex.approved === null, clip }
  }
  return null
}

/** Why this request does not match its exception entry, or null when it does. voiceId is checked after resolve. */
function mismatch(ex, { courseCode, role, text, voiceId, dryRun }) {
  if (!ex.courseCodes.includes(courseCode)) return `course ${courseCode} — the exception covers ${ex.courseCodes.join(', ')} only`
  if (role !== ex.role) return `role ${role} — the exception covers ${ex.role} only`
  if (text !== ex.clip.text) return `text "${text}" — this key was approved as "${ex.clip.text}"`
  if (voiceId != null && voiceId !== ex.voiceId) return `voice ${voiceId} — the exception covers ${ex.voiceId} only`
  if (ex.pending && !dryRun) return 'not approved yet — Tom has to hear these takes and say yes; only a dry run is answered'
  return null
}

module.exports = { exceptionFor, mismatch, EXCEPTIONS }
