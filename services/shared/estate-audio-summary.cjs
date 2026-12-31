'use strict'
/**
 * estate-audio-summary.cjs — keeps the course_audio aggregates behind estate_map() fresh.
 *
 * estate_map() used to group all of course_audio on every call and outgrew the 8 s DB statement
 * limit (Tom: do NOT raise it). It now reads small summary tables; this refreshes them ONE
 * COURSE PER rpc, so every statement is an index-only read of a single course and none can reach
 * the limit. A course that fails is reported and skipped — it keeps its previous totals and the
 * rest still refresh. Per-row triggers on course_audio are deliberately not used (26 indexes,
 * heavy writes). Totals that actually moved are logged in estate_audio_refresh_log by the SQL.
 *
 * ONLY COURSES WHOSE CONTENT MOVED (cs #450): each run recounted all 163 courses for none or one that
 * had changed, 6% of the live database's API time. courses.content_stamp moves on every insert, update
 * and delete of course_audio (trigger course_audio_touch_content_stamp), direct SQL included. That
 * trigger swallows its own failures, and a clip moved between courses stamps only the new one: such a
 * course's totals stay as they were until its next change. Totals are a report; nothing is decided from
 * them. POPTY_ESTATE_AUDIO_ALL=on recounts everything. Nothing runs on a clock (Tom, 2026-12-30): the
 * estate map asks for this when somebody reads it.
 */

// content_stamp is the START of its transaction, which may have committed after the count was taken.
const STAMP_MARGIN_MS = 10 * 60_000

/** Pure: the courses to recount. courses = [{course_code, content_stamp}], summaries = [{course_code, refreshed_at}]. */
function coursesDue({ courses, summaries }) {
  const counted = new Map(summaries.map((s) => [s.course_code, Date.parse(s.refreshed_at)]))
  return courses.filter((c) => {
    const at = counted.get(c.course_code)
    const stamp = Date.parse(c.content_stamp)
    return !(stamp < at - STAMP_MARGIN_MS) // a missing date is NaN: due
  }).map((c) => c.course_code)
}

async function refreshEstateAudioSummary({ rpc, listCourses, log = () => {}, hasRoom = () => true }) {
  const courses = await listCourses()
  const out = { ok: 0, failed: [], changed: [], deadStubs: null }
  for (const [i, course] of courses.entries()) {
    // One course at a time, and none while the live database is short of memory (cs #528): the rest keep
    // their last totals, are still due, and are counted the next time the estate map asks.
    if (!hasRoom()) {
      out.leftForLater = courses.length - i
      log(`estate audio summary: stopped, database memory low or unknown; ${i} of ${courses.length} courses done, ${out.leftForLater} left for next time`)
      return out
    }
    const { data, error } = await rpc('refresh_estate_audio_course', { p_course: course })
    if (error) { out.failed.push({ course, error: error.message }); continue }
    out.ok++
    if (data && data.changed) {
      out.changed.push({ course, clips: data.clips_after - data.clips_before, veracity: data.veracity_after - data.veracity_before })
    }
  }
  if (!courses.length) return out // nothing moved
  const stubs = await rpc('refresh_estate_audio_dead_stubs', {})
  if (stubs.error) out.failed.push({ course: '(dead_stubs)', error: stubs.error.message })
  else out.deadStubs = stubs.data
  log(`estate audio summary: ${out.ok}/${courses.length} courses refreshed, ${out.changed.length} changed`
    + (out.failed.length ? `, FAILED ${out.failed.map(f => `${f.course}: ${f.error}`).join('; ')}` : ''))
  return out
}

module.exports = { coursesDue, refreshEstateAudioSummary }
