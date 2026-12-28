#!/usr/bin/env node
/**
 * weekly-people-report.cjs — Kai's Monday report on the people working in Popty (job #501).
 *
 * Three sections, each per person, last 7 days and all-time: RECORDERS (the booth's own artist
 * overview), VOLUNTEER BUILDERS (Popty role 'editor', from the edit log) and PROOFREADING (approvals,
 * flags and checks). The rules live in people-report-lib.cjs; this file only reads and delivers.
 *
 * READ-ONLY. It reads: the booth overview (booth-artists-reader.cjs, the same code the God-admin
 * /admin/recording page uses), dashboard_users, content_edit_events (human actors), course_seeds
 * approvals, lego_proof_flags and phrase_proof_flags — through the agent login (agent-db.cjs, 5 s
 * cap) and Popty's own Supabase client. It writes nothing to the database.
 *
 *   node tools/reports/weekly-people-report.cjs                  markdown to stdout
 *   node tools/reports/weekly-people-report.cjs --out FILE       markdown to FILE
 *   node tools/reports/weekly-people-report.cjs --publish        write, publish as a surface doc and
 *                                                                post one summary line to Kai's Watson
 *     --to <person>   who gets the line (default Kai)   --days <n>   window (default 7)
 *   node tools/reports/weekly-people-report.cjs --publish-saved FILE   deliver a report a failed run already
 *                                                                wrote, WITHOUT reading the database again
 *     --slack-out FILE   the South Welsh booth block for Aran, plain text (default: beside --out)
 *
 * Identity for --publish: the conversation token in CS_CONV_TOKEN when run from a surface job, else
 * the cron fleet's session (command-surface/ops/cs-cron-identity.js) when run by the Monday timer
 * (ops/systemd/popty-people-report.timer). A copy is kept under the shared Popty checkout's
 * gitignored scripts/. The TEXT is sent, never its path: the timer runs on watson-1 and the surface on
 * hetzner-1, which refuses a path it cannot see with a bare 403 (28 Dec 2026, cs #509). A doc sent as text
 * has no repo to be read through, so the recipient is named as its reader.
 */

'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')

const REPO = path.join(__dirname, '..', '..')
require('dotenv').config({ path: path.join(REPO, '.env') })

const lib = require('./people-report-lib.cjs')

const SURFACE = process.env.CS_SURFACE || 'http://localhost:4317'
const SHARED_CHECKOUT = path.join(os.homedir(), 'SSi', 'ssi-dashboard-v7-clean')
const DEFAULT_OUT_DIR = path.join(SHARED_CHECKOUT, 'scripts', 'people-report')

function arg(name, fallback = null) {
  const i = process.argv.indexOf(name)
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback
}
const flag = (name) => process.argv.includes(name)

// ── READS ─────────────────────────────────────────────────────────────────────────────────────────

async function readRecorders() {
  const supabaseClient = require('../../services/supabase-client.cjs')
  if (!supabaseClient.isInitialized()) throw new Error('Popty\'s Supabase client is not configured on this machine (no SUPABASE_URL / SUPABASE_SERVICE_KEY in .env)')
  const { createArtistsReader } = require('../../services/voice-engine/booth-artists-reader.cjs')
  const quiet = { log() {}, info() {}, warn: (m) => process.stderr.write(`${m}\n`), error: (m) => process.stderr.write(`${m}\n`) }
  return createArtistsReader({ getDb: () => supabaseClient.getClient(), logger: quiet }).buildOverview()
}

const EVENTS_SQL = `
  SELECT occurred_at, course_code, operation, surface, actor_id, actor_label, actor_role, actor_verified,
         scope->'seed_numbers' AS seeds,
         CASE WHEN jsonb_typeof(scope->'lego_ids') = 'array' THEN jsonb_array_length(scope->'lego_ids') ELSE 0 END AS legos,
         CASE WHEN jsonb_typeof(scope->'phrase_ids') = 'array' THEN jsonb_array_length(scope->'phrase_ids') ELSE 0 END AS phrases,
         detail->'ops' AS ops
    FROM content_edit_events
   WHERE actor_kind = 'human'
   ORDER BY occurred_at`

const APPROVALS_SQL = `
  SELECT s.course_code, s.seed_number, s.approved_at,
         e.actor_kind, e.actor_id, e.actor_label, e.occurred_at AS event_at
    FROM course_seeds s
    LEFT JOIN content_edit_events e ON e.id = s.last_edit_event_id
   WHERE s.approved_at IS NOT NULL AND s.approved_at >= $1`

const FLAGS_SQL = `
  SELECT 'lego' AS kind, course_code, flagged, flagged_by, updated_at FROM lego_proof_flags
  UNION ALL
  SELECT 'phrase' AS kind, course_code, flagged, flagged_by, updated_at FROM phrase_proof_flags`

const PROGRESS_SQL = `
  SELECT course_code, count(*)::int AS total, count(approved_at)::int AS approved
    FROM course_seeds WHERE course_code = ANY($1::text[]) GROUP BY course_code`

/** One read; a failure becomes a gap with the database's own words, never a crash. */
async function tryQuery(pg, label, sql, params, gaps) {
  try { return (await pg.query(sql, params)).rows } catch (e) {
    gaps.push(`${label} could not be read this week (${e.message}), so the numbers that depend on it are missing, not zero.`)
    return null
  }
}

// What the recorders actually SENT (Kai's calibration check, 2026-10-27): one recording_provenance
// row per booth upload, re-reads included; quality_notes carries the slot's voice id and the clip it
// landed on as JSON (services/recording-upload-helpers.cjs buildProvenanceContext). Rows whose notes
// are not JSON have no voice and are counted under a null voice_id, reported as unattributable.
const UPLOADS_SQL = `
  SELECT n.notes->>'voice_id' AS voice_id, count(*)::int AS takes,
         count(DISTINCT n.notes->>'course_audio_id')::int AS clips, max(p.recorded_at) AS last
    FROM recording_provenance p
    CROSS JOIN LATERAL (SELECT CASE WHEN p.quality_notes::text LIKE '{%' THEN p.quality_notes::text::jsonb END AS notes) n
   WHERE p.recorded_at >= $1
   GROUP BY 1`

// Saves made by agents and services this week, per course: never anyone's numbers, shown beside them.
const AGENT_EDITS_SQL = `
  SELECT e.course_code, e.actor_kind, count(DISTINCT e.id)::int AS saves, count(DISTINCT s.v)::int AS seeds,
         string_agg(DISTINCT e.actor_label, ', ') AS labels
    FROM content_edit_events e
    LEFT JOIN LATERAL jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(e.scope->'seed_numbers') = 'array' THEN e.scope->'seed_numbers' ELSE '[]'::jsonb END) AS s(v) ON true
   WHERE e.occurred_at >= $1 AND e.actor_kind <> 'human'
   GROUP BY 1, 2
   ORDER BY 3 DESC`

async function gather({ now, days }) {
  const since = now - days * 24 * 3600 * 1000
  const gaps = []
  const d = { now, since, gaps, recorders: {}, builders: {}, proof: {}, agents: null }

  const agentDb = require('../../services/shared/agent-db.cjs')
  let pg = null
  try { pg = await agentDb.connect({ app: 'tool:weekly-people-report' }) } catch (e) {
    const msg = `the database could not be reached (${e.message}).`
    d.builders = { error: msg }; d.proof = { error: msg }
  }
  try {
    let uploads = null
    let paceUploads = null
    if (pg) {
      // The South Welsh section's pace: booth uploads over the last 4 weeks (job #513).
      const pace = await tryQuery(pg, 'Four-week booth uploads (recording_provenance)', UPLOADS_SQL, [new Date(now - 28 * 24 * 3600 * 1000).toISOString()], gaps)
      if (pace) paceUploads = lib.uploadMap(pace)
      const wk = await tryQuery(pg, 'Booth uploads (recording_provenance)', UPLOADS_SQL, [new Date(since).toISOString()], gaps)
      const all = wk ? await tryQuery(pg, 'All-time booth uploads (recording_provenance)', UPLOADS_SQL, [new Date(0).toISOString()], gaps) : null
      if (wk && all) {
        uploads = { week: lib.uploadMap(wk), all: lib.uploadMap(all) }
        const anon = wk.filter((r) => !r.voice_id).reduce((s, r) => s + r.takes, 0)
        if (anon) gaps.push(`${n(anon)} booth uploads this week carry no voice in their provenance notes, so they are not credited to any recorder.`)
      }
    }
    try { d.recorders = { rows: lib.recorderRows(await readRecorders(), now, uploads) } } catch (e) {
      d.recorders = { error: `the booth overview could not be built (${e.message}).` }
    }
    if (d.recorders.rows && uploads) {
      // Uploads whose voice is no artist the booth lists today: say so rather than drop them.
      const known = new Set(d.recorders.rows.flatMap((r) => r.spellings || [r.voiceId]))
      const stray = [...uploads.week.entries()].filter(([v, u]) => v && !known.has(v) && u.takes > 0)
      if (stray.length) gaps.push(`Booth uploads this week under voices the booth does not list as an artist: ${stray.map(([v, u]) => `${v} ${n(u.takes)}`).join(', ')}.`)
    }
    await addCymSouth(d, uploads, paceUploads)
    if (!pg) return finishGaps(d)

    const users = await tryQuery(pg, 'Popty logins (dashboard_users)', 'SELECT email, name, role, courses, invited_at FROM dashboard_users', [], gaps)
    const events = await tryQuery(pg, 'The edit log (content_edit_events)', EVENTS_SQL, [], gaps)
    // All-time approvals would credit every seed ever approved; the approver can only be read for
    // approvals that are still standing, so all-time is "approved and still approved".
    const approvals = await tryQuery(pg, 'Seed approvals (course_seeds)', APPROVALS_SQL, [new Date(0).toISOString()], gaps)
    const proofFlags = await tryQuery(pg, 'LEGO and phrase proof flags', FLAGS_SQL, [], gaps)
    const agents = await tryQuery(pg, 'Agent and tool edits (content_edit_events)', AGENT_EDITS_SQL, [new Date(since).toISOString()], gaps)
    d.agents = agents ? agents.map((a) => ({ ...a, labels: a.labels && a.labels.length > 90 ? `${a.labels.slice(0, 90)}…` : a.labels })) : null

    if (!events) d.builders = { error: 'the edit log could not be read.' }
    else d.builders = lib.builderRows(users || [], events, since, now)

    if (!events && !approvals && !proofFlags) d.proof = { error: 'none of the proofreading sources could be read.' }
    else {
      d.proof = lib.proofRows({ users: users || [], events: events || [], approvals: approvals || [], proofFlags: proofFlags || [], since })
      const courses = [...new Set([...d.proof.rows.map((r) => r.course), ...Object.keys(d.proof.unattributed)])]
      const prog = courses.length ? await tryQuery(pg, 'Course approval totals', PROGRESS_SQL, [courses], gaps) : []
      d.proof.courseProgress = Object.fromEntries((prog || []).map((r) => [r.course_code, r]))
    }
    if (!users) gaps.push('Without dashboard_users, nobody can be told apart as a builder (role editor), so section 2 is empty for that reason.')
  } finally { if (pg) await pg.end().catch(() => {}) }
  return finishGaps(d)
}

const n = (x) => Number(x || 0).toLocaleString('en-GB')

const POPTY = process.env.POPTY_API || 'http://localhost:3470'

/** The booth's coverage bar, through Popty's own route (live, read-only): the fallback when the
 *  booth overview cannot be built here. */
async function readCoverage() {
  const r = await fetch(`${POPTY}/api/recording/coverage`, { headers: { 'x-agent-id': 'tool:weekly-people-report' }, signal: AbortSignal.timeout(120000) })
  if (!r.ok) throw new Error(`GET /api/recording/coverage → ${r.status}`)
  return r.json()
}

/** Section 0, South Welsh booth (Aran, job #513): always built; what is unread becomes a gap. */
async function addCymSouth(d, uploads, paceUploads) {
  const rows = d.recorders && d.recorders.rows ? d.recorders.rows : null
  const queued = rows && lib.CYM_SOUTH_VOICES.every((v) => {
    const r = rows.find((x) => x.voiceId === v.voiceId)
    return r && !r.queueUnavailable && (r.projects || []).some((p) => /^cym_s/.test(p.courseCode || ''))
  })
  let coverage = null
  if (!queued) {
    try { coverage = await readCoverage() } catch (e) {
      d.gaps.push(`South Welsh booth: neither the booth overview nor Popty's coverage route could be read (${e.message}), so Eleri's and Dan's totals and weeks left are missing, not zero.`)
    }
  }
  const uploadsOk = uploads && paceUploads
  if (!uploadsOk) d.gaps.push('South Welsh booth: booth uploads (recording_provenance) could not be read, so lines this week and the pace are missing, not zero.')
  d.cymSouth = lib.cymSouthRows({ recorderRows: rows, coverage, uploads: uploadsOk ? { week: uploads.week, pace: paceUploads } : null })
  if (!queued && coverage) d.gaps.push('South Welsh booth: the booth overview could not be built here, so totals are the booth coverage count — every cast pod, seed and LEGO line for the voice — WITHOUT the practice-phrase batches in their queues. The phrase batches are uncounted, so the totals are too low by that much and the weeks left too short.')
}

/** The standing blind spots, said every week so a zero is never mistaken for a fact. */
function finishGaps(d) {
  d.gaps.push(
    'Recorders: "takes uploaded" counts every booth upload, re-reads included (recording_provenance). "Clips stored" counts new clip rows under the voice: a re-read replaces its clip in place and adds none, while one take can become several clips (the same words stored for more than one course, or a long take cut into lines). Neither number is an estimate; they answer different questions.',
    'Proofreading done outside Popty — notes sent in by email or document and applied by agents (Deborah\'s deu_for_eng notes, for example) — is recorded against the agent that applied it, never the proofreader. Popty does not record whose notes an agent was applying, so that work shows only as agent saves in the course (listed above). Flags and notes proofreaders leave themselves on the LEGO and phrase proof pages ARE counted, by their email.',
    'Proofreading: the stand-alone proofread tool (tools/proofread) records neither who approved a seed nor its per-phrase OK/flag ticks in the database — the ticks stay in a file on the machine it runs on. Its approvals are counted per course as "no approver recorded"; its phrase checks and flags are not visible here.',
    'Proofreading: "approved" means approved and still approved now. A seed approved and later unapproved by a fix no longer counts, and the approver is only known when the approval came through a Popty route that records the person.',
    'LEGO and phrase proof flags keep only their latest state, so a flag raised and cleared within the week does not show.',
    'Builders: the edit log names a person only for saves made through Popty since the editor-identity ruling (1 Sept 2026); earlier edits carry no name, so "all-time" means since then. Seed text saves do not say whether a seed was new or changed, so they read "written/edited". Edits made by agents or tools are left out — people only.',
    'People are matched to their Popty login by the name or email the edit log carries; a login renamed since may show twice.',
  )
  return d
}

// ── DELIVERY ──────────────────────────────────────────────────────────────────────────────────────

function identityHeaders() {
  if (process.env.CS_CONV_TOKEN) return { 'x-cs-conv': process.env.CS_CONV_TOKEN }
  try { return require(path.join(os.homedir(), 'command-surface', 'ops', 'cs-cron-identity.js')).identityHeaders(SURFACE) } catch { return {} }
}

async function post(route, body) {
  const r = await fetch(`${SURFACE}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...identityHeaders() }, body: JSON.stringify(body) })
  const text = await r.text()
  let json = null; try { json = JSON.parse(text) } catch {}
  if (!r.ok || (json && json.ok === false)) throw new Error(`${route} → ${r.status} ${text.slice(0, 300)}`)
  return json || {}
}

const summaryFile = (out) => `${out.replace(/\.md$/, '')}-summary.txt`

/** Publish the report's text for one person and post them the one line. Nobody else is told. */
async function deliver(md, summary, to) {
  const title = (md.match(/^# (.+)$/m) || [])[1]
  if (!title || !summary) throw new Error('nothing published: the report has no title or no summary line')
  const doc = await post('/api/publish-doc', { content: md, title, internal: true, readers: [to.toLowerCase()] })
  if (!doc.url) throw new Error(`publish-doc returned no url: ${JSON.stringify(doc).slice(0, 200)}`)
  const sent = await post('/api/surface-notice', { toPerson: to, text: `${summary} ${doc.url}`, relay: 'people-report' })
  process.stderr.write(`published ${doc.url}; line to ${to}: ${JSON.stringify(sent)}\n`)
}

async function main() {
  const saved = arg('--publish-saved')
  if (flag('--publish-saved')) {
    if (!saved) throw new Error('--publish-saved needs the report file')
    await deliver(fs.readFileSync(saved, 'utf8'), fs.readFileSync(summaryFile(saved), 'utf8').trim(), arg('--to', 'Kai'))
    return 0
  }
  const now = Date.now()
  const days = Number(arg('--days', 7)) || 7
  const d = await gather({ now, days })
  const md = lib.renderReport(d)
  const summary = lib.summaryLine(d)
  const publish = flag('--publish')
  let out = arg('--out')
  if (!out && publish) out = path.join(DEFAULT_OUT_DIR, `people-report-${new Date(now).toISOString().slice(0, 10)}.md`)
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, md); fs.writeFileSync(summaryFile(out), `${summary}\n`) } else process.stdout.write(`${md}\n`)
  // The Slack block for Aran on its own (job #513), plain text, ready to paste.
  const slackOut = arg('--slack-out') || (out ? out.replace(/\.md$/, '') + '-cym-south.txt' : null)
  if (slackOut) fs.writeFileSync(slackOut, `${lib.cymSouthBlock(d.cymSouth, d.since, now)}\n`)
  process.stderr.write(`${summary}\n`)
  if (!publish) return 0
  await deliver(md, summary, arg('--to', 'Kai'))
  return 0
}

if (require.main === module) {
  main().then((code) => process.exit(code), (err) => { process.stderr.write(`weekly-people-report: ${err.stack || err.message}\n`); process.exit(1) })
}

module.exports = { gather, finishGaps }
