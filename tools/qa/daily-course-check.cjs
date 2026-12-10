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
 *
 * WHAT COUNTS:
 *   - REACHABLE: new_app_status beta/live, or legacy_app_status beta/released, plus ABOUT_TO_LAUNCH.
 *   - A SLOT IS NAMED when the course's stored voice_config.voices[role].voiceId is set, or the language
 *     recording policy casts a voice on it (recordist-queue seedCastEntry — the booth's own cast).
 *   - A HUMAN-VOICED TARGET (services/shared/human-voice-courses.cjs) must be cast by the booth policy on
 *     target1 and target2, and the course must have running-order seeds — the lines that booth reads.
 *     ("Has lines" is read as: cast entry present + seeds in running order. The booth's per-voice line
 *     count lives behind GET routes that log an artist arrival, so it is deliberately not called.)
 *   - PRACTICE-PHRASE CENSUS HOOK: censusHook() below. #822·AS's paid-course census had not landed as a
 *     command when this was written; wire it there so one daily check covers both.
 */
'use strict'
require('../../services/shared/db-load-gate.cjs').install('daily-course-check')

const http = require('http')
const agentDb = require('../../services/shared/agent-db.cjs')
const q = require('../../services/voice-engine/recordist-queue.cjs')
const { withoutRetired } = require('../../services/shared/policy-voice-patch.cjs')
const { canonicalLanguage } = require('../../services/shared/clip-identity.cjs')
const { HUMAN_VOICE_TARGET_LANGS } = require('../../services/shared/human-voice-courses.cjs')

const ROOM = process.env.COURSE_CHECK_ROOM || '417b395c-c99b-467d-add4-585bbfb6ac97' // Aran's Watson room
const ABOUT_TO_LAUNCH = ['cym_nv2_for_eng', 'cym_sv2_for_eng']
const SLOTS = ['known', 'target1', 'target2']
const PRINT = process.argv.includes('--print')

function assertCopy() {
  const db = process.env.QA_COPY_DB
  const m = /^[a-z]+:\/\/[^/]*\/([^?#]+)/i.exec(process.env.DATABASE_URL || '')
  if (!db || !m || decodeURIComponent(m[1]) !== db) {
    console.error('refused: load the nightly copy first (set -a; . ~/ssi-restore/qa-copy.env; set +a)')
    process.exit(2)
  }
}

/** HOOK for #822·AS's practice-phrase census: return failure strings, [] when clean. */
async function censusHook(/* pg, courses */) { return [] }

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

async function main() {
  assertCopy()
  const pg = await agentDb.connect({ url: process.env.DATABASE_URL, app: 'agent:daily-course-check' })
  const fails = []
  try {
    const courses = (await pg.query(
      `SELECT course_code, voice_config, target_lang, known_lang, dialect FROM courses
        WHERE new_app_status IN ('beta','live') OR legacy_app_status IN ('beta','released') OR course_code = ANY($1::text[])
        ORDER BY course_code`, [ABOUT_TO_LAUNCH])).rows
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
      if (missing.length) fails.push(`${c.course_code}: no voice for ${missing.join(', ')}`)
      if (HUMAN_VOICE_TARGET_LANGS.has(tl)) {
        const noBooth = ['target1', 'target2'].filter((r) => !booth[r] && !missing.includes(r))
        if (noBooth.length) fails.push(`${c.course_code}: no booth voice for ${noBooth.join(', ')}`)
        if (!seedsIn.get(c.course_code)) fails.push(`${c.course_code}: booths have no lines (no running-order seeds)`)
      }
    }
    fails.push(...(await censusHook(pg, courses)))
  } finally { await pg.end() }

  if (!fails.length) { console.log(`clean ${new Date().toISOString()}`); return }
  const line = `Daily course check: ${fails.length} problem${fails.length > 1 ? 's' : ''} — ${fails.join('; ')}`
  console.log(line)
  if (PRINT) return
  const code = await post(line)
  if (code < 200 || code >= 300) { console.error(`post to room failed: HTTP ${code}`); process.exit(1) }
}

function pick(o, keys) { const out = {}; for (const k of keys) if (o[k]) out[k] = o[k]; return out }

main().catch((e) => { console.error(e.stack || e.message); process.exit(1) })
