/**
 * missing-clip-census.cjs — the practice lines a learner never meets because a recording is missing (cs #669).
 * Part of tools/qa/daily-course-check.cjs; SELECTs only, on the nightly copy.
 *
 * The app keeps a phrase or LEGO out of practice unless known, target1 and target2 all have a clip
 * (ssi-learning-app packages/core/src/script/courseBundle.ts, phrasesByLegoAndRole). Nothing is heard and nothing is
 * logged. The nightly count that watched this (tools/qa/audio-gap) lost its timer on 2026-11-05.
 *
 * A GAP is a line missing a clip anywhere up to the last recorded seed (one where at least half the lines have all
 * three). Seeds past that are backlog, not gaps: many courses are recorded only part of the way. The mark never
 * moves back, or losing the last seeds' clips would read as backlog.
 * Not lines: component tiles, and anything with no known or no target text (particles are silent on purpose).
 *
 * Every course is counted. One that learners cannot reach and that is under 90% recorded is still being made, so it is
 * in the log only; it is judged from the day it reaches 90%, and from then on whatever it falls to.
 *
 * NEW is judged line by line against the record of the last run, so one filled and one lost is still news.
 */
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')

const STATE = process.env.COURSE_CHECK_CLIP_STATE || path.join(os.homedir(), '.local/state/popty-course-check/missing-clips.json')
const FINISHED = 0.9
const MAX_COURSES = 12 // named in one message; the rest are counted, and the log has them all

// Welsh v2 plays a line with either Welsh voice, so only a line with neither is a gap there.
const { ONE_VOICE_COURSES } = require('../../services/shared/one-voice-courses.cjs')
const ONE_VOICE = `($1 IN (${[...ONE_VOICE_COURSES].map((c) => `'${c}'`).join(', ')}))`

const SQL = `
  WITH lines AS (
    SELECT id::text AS id, seed_number, known_audio_id AS k, target1_audio_id AS t1, target2_audio_id AS t2
      FROM course_practice_phrases
     WHERE course_code = $1 AND phrase_role <> 'component' AND btrim(known_text) <> '' AND btrim(target_text) <> ''
    UNION ALL
    SELECT lego_id, seed_number, known_audio_id, target1_audio_id, target2_audio_id
      FROM course_legos
     WHERE course_code = $1 AND btrim(known_text) <> '' AND btrim(target_text) <> ''
  ), checked AS (
    SELECT l.id, l.seed_number, ak.id IS NULL AS k, a1.id IS NULL AND (a2.id IS NULL OR NOT ${ONE_VOICE}) AS t1,
           a2.id IS NULL AND (a1.id IS NULL OR NOT ${ONE_VOICE}) AS t2
      FROM lines l
      LEFT JOIN course_audio ak ON ak.id = l.k
      LEFT JOIN course_audio a1 ON a1.id = l.t1
      LEFT JOIN course_audio a2 ON a2.id = l.t2
  )
  SELECT seed_number AS seed, count(*)::int AS total,
         count(*) FILTER (WHERE k)::int AS known, count(*) FILTER (WHERE t1)::int AS target1, count(*) FILTER (WHERE t2)::int AS target2,
         coalesce(array_agg(id ORDER BY id) FILTER (WHERE k OR t1 OR t2), '{}') AS gaps
    FROM checked GROUP BY seed_number ORDER BY seed_number`

/** One course's seeds against the record of the last run. Pure. */
function judge(seeds, before) {
  const told = new Set((before && before.gaps) || [])
  const upTo = seeds.reduce((n, s) => ((s.total - s.gaps.length) * 2 >= s.total ? Math.max(n, s.seed) : n), (before && before.upTo) || 0)
  const out = { upTo, total: 0, gaps: [], fresh: [], backlog: 0, slots: { known: 0, target1: 0, target2: 0 } }
  for (const s of seeds) {
    out.total += s.total
    if (s.seed > upTo) { out.backlog += s.gaps.length; continue }
    out.gaps.push(...s.gaps)
    for (const k of Object.keys(out.slots)) out.slots[k] += s[k]
  }
  out.fresh = out.gaps.filter((id) => !told.has(id))
  return out
}

/** Is this course judged, or still being made? Pure. */
function isJudged(r, { reachable, seenBefore }) {
  return reachable || seenBefore || (r.total > 0 && 1 - (r.gaps.length + r.backlog) / r.total >= FINISHED)
}

/** The one sentence for the message, or null when no course has a new gap. Pure. */
function sentence(results, firstRun) {
  const news = results.filter((r) => r.fresh.length).sort((a, b) => b.fresh.length - a.fresh.length)
  if (!news.length) return null
  const each = news.slice(0, MAX_COURSES).map((r) =>
    `${r.course} ${r.fresh.length}${r.gaps.length > r.fresh.length ? ` new, ${r.gaps.length} in all` : ''}`
    + ` (no clip: known ${r.slots.known}, target1 ${r.slots.target1}, target2 ${r.slots.target2}; e.g. ${r.fresh[0]})`)
  const more = news.length > MAX_COURSES ? `, and ${news.length - MAX_COURSES} more courses` : ''
  return `${news.reduce((n, r) => n + r.fresh.length, 0)} ${firstRun ? '' : 'more '}practice lines in ${news.length} course${news.length > 1 ? 's' : ''}`
    + ` are never played because a recording is missing${firstRun ? ' (first count: the standing total)' : ''}: ${each.join(', ')}${more}`
}

function readState() {
  let raw
  try { raw = fs.readFileSync(STATE, 'utf8') } catch (e) { if (e.code === 'ENOENT') return { courses: {} }; throw e }
  return JSON.parse(raw)
}

/** { fails, log, save }: a count that cannot be made is itself a failure; save() records what was told. */
async function missingClipCensus(pg, reachable, courses) {
  const fails = [], log = [], results = []
  let state
  try { state = readState() } catch (e) {
    return { fails: [`missing recordings could not be compared with the last run: ${STATE}: ${e.message}`], log, save() {} }
  }
  for (const course of courses) {
    try {
      const r = { course, ...judge((await pg.query(SQL, [course])).rows, state.courses[course]) }
      const judged = isJudged(r, { reachable: reachable.includes(course), seenBefore: !!state.courses[course] })
      if (judged) results.push(r)
      if (r.gaps.length || r.backlog) {
        log.push(`missing clips: ${course}: ${r.gaps.length} lines never played (${r.fresh.length} new); ${r.backlog} in seeds not recorded yet`
          + (judged ? '' : ' (course still being made: not in the message)'))
      }
    } catch (e) { fails.push(`${course}: missing recordings could not be counted (${e.message})`) }
  }
  const said = sentence(results, !Object.keys(state.courses).length)
  if (said) fails.unshift(said)
  return {
    fails, log,
    save() {
      // Courses not read this time keep their last record.
      for (const r of results) state.courses[r.course] = { gaps: r.gaps, upTo: r.upTo }
      state.at = new Date().toISOString()
      fs.mkdirSync(path.dirname(STATE), { recursive: true })
      fs.writeFileSync(`${STATE}.tmp`, JSON.stringify(state))
      fs.renameSync(`${STATE}.tmp`, STATE)
    },
  }
}

module.exports = { missingClipCensus, judge, isJudged, sentence }
