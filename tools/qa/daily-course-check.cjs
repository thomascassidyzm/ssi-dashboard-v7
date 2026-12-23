#!/usr/bin/env node
/**
 * daily-course-check.cjs — READ-ONLY. Every morning (ops/systemd/popty-daily-course-check.timer, 07:30 UK):
 * for every course a learner can reach (or named in ABOUT_TO_LAUNCH), is a voice named for every slot
 * (known, target1, target2), and does every human (booth) voice cast on it have lines to read?
 * Silent when clean; on any failure posts ONE plain line to Aran's Watson room (cs #828·AS guard 3).
 *
 * Why: 2026-12-09 a bulk settings copy (#501·AS) blanked cym_sv2_for_eng's Dan/Eleri cast and the two
 * booths quietly showed no South lines overnight. Nobody noticed.
 *
 * COPY ONLY, BY CONSTRUCTION: refuses unless QA_COPY_DB is the database DATABASE_URL names
 * (~/ssi-restore/qa-copy.env). SELECTs only, through services/shared/agent-db.cjs. Writes nothing.
 *   set -a; . ~/ssi-restore/qa-copy.env; set +a; node tools/qa/daily-course-check.cjs [--print]
 * --print: print the line(s) instead of posting.
 * --course <code[,code]>: check just these courses, reachable or not. Always prints, never posts.
 *
 * WHAT COUNTS:
 *   - REACHABLE: new_app_status beta/live, or legacy_app_status beta/released, plus ABOUT_TO_LAUNCH.
 *   - A SLOT IS NAMED when the course's stored voice_config.voices[role].voiceId is set, or the language
 *     recording policy casts a voice on it (recordist-queue seedCastEntry — the booth's own cast).
 *   - A SLOT WITH NO NAMED VOICE is a problem only when recordings are missing, and the line then says how many
 *     (cs #119·BC: "no voice" on cym_anthem_for_jpn read as missing recordings when all of them were there). Every
 *     line in the role having a clip gives the NOTE "voice not named; no recordings missing": always printed,
 *     never the reason for a post, never counted as a problem. Lines counted: phrases, LEGOs, and seeds that have
 *     LEGOs (as tools/qa/audio-gap); a link to a clip that no longer exists counts as missing.
 *   - A HUMAN-VOICED TARGET (services/shared/human-voice-courses.cjs) must be cast by the booth policy on
 *     target1 and target2, and the course must have running-order seeds — the lines that booth reads.
 *     ("Has lines" is read as: cast entry present + seeds in running order. The booth's per-voice line
 *     count lives behind GET routes that log an artist arrival, so it is deliberately not called.)
 *   - NO RUNNING-ORDER SEEDS is a problem unless every line in all three roles already has its clip, by the same
 *     count (cs #123·BC: nothing is left to record). Then it is the NOTE "no booth lines; no recordings missing".
 *     Any clip missing, a role with no lines, or a count that cannot be read: still a problem.
 *   - PRACTICE PHRASES (cs #639): the player silently drops a phrase short of any of its three clips, so censusHook()
 *     counts them per course, by missing clip. A link to a clip that no longer exists counts as missing.
 */
'use strict'
require('../../services/shared/db-load-gate.cjs').install('daily-course-check')

const http = require('http')
const agentDb = require('../../services/shared/agent-db.cjs')
const q = require('../../services/voice-engine/recordist-queue.cjs')
const { withoutRetired } = require('../../services/shared/policy-voice-patch.cjs')
const { canonicalLanguage } = require('../../services/shared/clip-identity.cjs')
const { phraseGapLine } = require('../../services/shared/course-completeness.cjs')
const { HUMAN_VOICE_TARGET_LANGS } = require('../../services/shared/human-voice-courses.cjs')

const ROOM = process.env.COURSE_CHECK_ROOM || '417b395c-c99b-467d-add4-585bbfb6ac97' // Aran's Watson room
const ABOUT_TO_LAUNCH = ['cym_nv2_for_eng', 'cym_sv2_for_eng']
const SLOTS = ['known', 'target1', 'target2']
const argAt = process.argv.indexOf('--course')
const ONLY = argAt < 0 ? null : String(process.argv[argAt + 1] || '').split(',').map((x) => x.trim()).filter(Boolean)
const PRINT = !!ONLY || process.argv.includes('--print')

function assertCopy() {
  const db = process.env.QA_COPY_DB
  const m = /^[a-z]+:\/\/[^/]*\/([^?#]+)/i.exec(process.env.DATABASE_URL || '')
  if (!db || !m || decodeURIComponent(m[1]) !== db) {
    console.error('refused: load the nightly copy first (set -a; . ~/ssi-restore/qa-copy.env; set +a)')
    process.exit(2)
  }
}

/** Practice phrases that cannot play, one problem string per course; [] when clean. Reads the nightly copy only. */
async function censusHook(pg, courses) {
  const { rows } = await pg.query(
    `SELECT p.course_code, count(*)::int AS total,
            count(*) FILTER (WHERE k.id IS NULL)::int AS known,
            count(*) FILTER (WHERE t1.id IS NULL)::int AS target1,
            count(*) FILTER (WHERE t2.id IS NULL)::int AS target2,
            count(*) FILTER (WHERE k.id IS NULL OR t1.id IS NULL OR t2.id IS NULL)::int AS silent
       FROM course_practice_phrases p
       LEFT JOIN course_audio k ON k.id = p.known_audio_id
       LEFT JOIN course_audio t1 ON t1.id = p.target1_audio_id
       LEFT JOIN course_audio t2 ON t2.id = p.target2_audio_id
      WHERE p.course_code = ANY($1::text[]) AND p.phrase_role IN ('build','practice','use','eternal_eligible')
      GROUP BY p.course_code ORDER BY p.course_code`, [courses.map((c) => c.course_code)])
  return rows.map((r) => [r.course_code, phraseGapLine(r)]).filter(([, line]) => line).map(([c, line]) => `${c}: ${line}`)
}

function post(text) {
  const body = JSON.stringify({ to: ROOM, text, automated: true })
  const headers = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
  if (process.env.COURSE_CHECK_CONV_TOKEN) headers['x-cs-conv'] = process.env.COURSE_CHECK_CONV_TOKEN
  return new Promise((resolve) => {
    const r = http.request({ host: 'localhost', port: 4317, path: '/api/reply', method: 'POST', headers },
      (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)) })
    r.on('error', () => resolve(0)); r.setTimeout(10000, () => r.destroy()); r.end(body)
  })
}

/** One course: { role: { total, missing } }: authored lines, and those with no clip (no link, or the clip row is gone). */
async function recordingsByRole(pg, courseCode) {
  const row = (await pg.query(
    `WITH lines AS (
       SELECT known_text, target_text, known_audio_id AS k, target1_audio_id AS t1, target2_audio_id AS t2
         FROM course_practice_phrases WHERE course_code = $1
       UNION ALL
       SELECT known_text, target_text, known_audio_id, target1_audio_id, target2_audio_id FROM course_legos WHERE course_code = $1
       UNION ALL
       SELECT s.known_text, s.target_text, s.known_audio_id, s.target1_audio_id, s.target2_audio_id FROM course_seeds s
        WHERE s.course_code = $1
          AND EXISTS (SELECT 1 FROM course_legos l WHERE l.course_code = $1 AND l.seed_number = s.seed_number)
     )
     SELECT count(*) FILTER (WHERE btrim(known_text) <> '')::int AS known_total,
            count(*) FILTER (WHERE btrim(known_text) <> '' AND ak.id IS NULL)::int AS known_missing,
            count(*) FILTER (WHERE btrim(target_text) <> '')::int AS target_total,
            count(*) FILTER (WHERE btrim(target_text) <> '' AND a1.id IS NULL)::int AS target1_missing,
            count(*) FILTER (WHERE btrim(target_text) <> '' AND a2.id IS NULL)::int AS target2_missing
       FROM lines
       LEFT JOIN course_audio ak ON ak.id = lines.k
       LEFT JOIN course_audio a1 ON a1.id = lines.t1
       LEFT JOIN course_audio a2 ON a2.id = lines.t2`, [courseCode])).rows[0]
  return {
    known: { total: row.known_total, missing: row.known_missing },
    target1: { total: row.target_total, missing: row.target1_missing },
    target2: { total: row.target_total, missing: row.target2_missing },
  }
}

/** recordingsByRole, or null when it cannot be read: callers then report the problem, never the note. */
async function readRecordings(pg, courseCode) {
  try { return await recordingsByRole(pg, courseCode) } catch (e) {
    console.error(`${courseCode}: recordings could not be counted: ${e.message}`)
    return null
  }
}

/** What one role's count says when it is not complete; null when every line has its clip. Pure. */
function roleGap(role, counts) {
  if (!counts) return `${role}: recordings could not be counted`
  const { total, missing } = counts[role]
  if (!total) return `${role}: the course has no lines yet`
  return missing === 0 ? null : `${role}: ${missing} of ${total} recordings missing`
}

/** A human-voiced course with no running-order seeds: { fail } or { note }. Pure. */
function noBoothLines(courseCode, counts) {
  const gaps = SLOTS.map((r) => roleGap(r, counts)).filter(Boolean)
  return gaps.length
    ? { fail: `${courseCode}: booths have no lines (no running-order seeds; ${counts ? gaps.join('; ') : 'recordings could not be counted'})` }
    : { note: `${courseCode}: no booth lines; no recordings missing` }
}

/** Unnamed roles against their recordings: a problem string (or null) and a note string (or null). Pure. */
function unnamedVoiceLines(courseCode, roles, counts) {
  const gaps = roles.filter((r) => roleGap(r, counts))
  const filled = roles.filter((r) => !gaps.includes(r))
  return {
    fail: gaps.length ? `${courseCode}: no voice named for ${gaps.join(', ')} (${gaps.map((r) => roleGap(r, counts)).join('; ')})` : null,
    note: filled.length ? `${courseCode}: ${filled.join(', ')} voice not named; no recordings missing` : null,
  }
}

async function main() {
  assertCopy()
  if (ONLY && !ONLY.length) { console.error('--course needs a course code'); process.exit(64) }
  const pg = await agentDb.connect({ url: process.env.DATABASE_URL, app: 'agent:daily-course-check' })
  const fails = [], notes = []
  try {
    const courses = (await pg.query(
      `SELECT course_code, voice_config, target_lang, known_lang, dialect FROM courses
        WHERE ($2::text[] IS NULL AND (new_app_status IN ('beta','live') OR legacy_app_status IN ('beta','released') OR course_code = ANY($1::text[])))
           OR course_code = ANY($2::text[])
        ORDER BY course_code`, [ABOUT_TO_LAUNCH, ONLY])).rows
    for (const code of ONLY || []) if (!courses.some((c) => c.course_code === code)) fails.push(`${code}: no such course`)
    const policies = (await pg.query('SELECT language, voices FROM language_recording_policy')).rows
      .map((r) => (r && r.voices ? { ...r, voices: withoutRetired(r.voices) } : r))
    const voicesFor = (lang) => q.policyVoiceList(policies.find((r) => { try { return canonicalLanguage(r.language) === lang } catch { return false } }))
    const seedsIn = new Map((await pg.query(
      'SELECT course_code, count(*)::int AS n FROM course_running_order WHERE course_code = ANY($1::text[]) GROUP BY course_code',
      [courses.map((c) => c.course_code)])).rows.map((r) => [r.course_code, r.n]))

    for (const c of courses) {
      let tl, kl
      try { tl = canonicalLanguage(c.target_lang); kl = canonicalLanguage(c.known_lang) } catch { tl = c.target_lang; kl = c.known_lang }
      const booth = { ...q.seedCastEntry(c, voicesFor(kl)), ...pick(q.seedCastEntry(c, voicesFor(tl)), ['target1', 'target2']) }
      const stored = (c.voice_config && c.voice_config.voices) || {}
      const missing = SLOTS.filter((r) => !String((stored[r] || {}).voiceId || '').trim() && !booth[r])
      if (missing.length) {
        const { fail, note } = unnamedVoiceLines(c.course_code, missing, await readRecordings(pg, c.course_code))
        if (fail) fails.push(fail)
        if (note) notes.push(note)
      }
      if (HUMAN_VOICE_TARGET_LANGS.has(tl)) {
        const noBooth = ['target1', 'target2'].filter((r) => !booth[r] && !missing.includes(r))
        if (noBooth.length) fails.push(`${c.course_code}: no booth voice for ${noBooth.join(', ')}`)
        if (!seedsIn.get(c.course_code)) {
          const { fail, note } = noBoothLines(c.course_code, await readRecordings(pg, c.course_code))
          if (fail) fails.push(fail)
          if (note) notes.push(note)
        }
      }
    }
    fails.push(...(await censusHook(pg, courses)))
  } finally { await pg.end() }

  for (const n of notes) console.log(`note (not a problem): ${n}`)
  if (!fails.length) { console.log(`clean ${new Date().toISOString()}`); return }
  const line = `Daily course check: ${fails.length} problem${fails.length > 1 ? 's' : ''} — ${fails.join('; ')}`
    + (notes.length ? `. Not a problem: ${notes.join('; ')}` : '')
  console.log(line)
  if (PRINT) return
  const code = await post(line)
  if (code < 200 || code >= 300) { console.error(`post to room failed: HTTP ${code}`); process.exit(1) }
}

function pick(o, keys) { const out = {}; for (const k of keys) if (o[k]) out[k] = o[k]; return out }

// Exit when done: the db-load gate's probe otherwise keeps the process alive until systemd's 10-minute stop.
main().then(() => process.exit(0)).catch((e) => { console.error(e.stack || e.message); process.exit(1) })
