#!/usr/bin/env node
/**
 * take-reclean.cjs — re-clean human booth takes from their untouched raw bytes with a fixed ffmpeg
 * chain and hand each cleaned take to Popty's own booth re-record route, exactly as if the speaker had
 * re-recorded the line. DRY BY DEFAULT. (cs #12·AO, following #5·AO.)
 *
 * WHY. Catrin's 24 Nov session (1,754 takes) was captured on the laptop's built-in mic instead of the
 * Blue Snowball (#969·AN). Tom, 2 Dec, on the #5·AO listening page: "Catrin's are bad but redeemable
 * with gentle as a setting. Almost all of the benefit is achieved by gentle." The chain lives in
 * ops/builtin-mic-cleanup/chain-gentle.txt; its measurements are in that README.
 *
 * THE GUARD (README "Bulk run"): the gentle chain learns its noise profile from 0.02–0.35 s of lead-in.
 * A take whose loudest 50 ms frame in that window is above −45 dBFS has voice or a knock there, and the
 * profile would eat the voice — so it gets the tracking-only chain instead (same highpass and EQ).
 *
 * WHAT MAKES IT SAFE
 *  1 · A BUILT-IN TAKE NEVER OVERRULES ANOTHER TAKE (Tom, 2 Dec: "we can NEVER allow a built in mic to
 *      overrule a plugged in mic"). A clip is replaced ONLY while its s3_key is still this take's own
 *      mastered key — read live immediately before the upload. A slot re-recorded since (or that never
 *      held this take: slow cadence is never filed) is skipped and logged.
 *  2 · THE TOOL WRITES NOTHING ITSELF. The write is POST /api/production/:course/recording/upload in
 *      regeneration mode (uuid = the clip row) on Popty's own production API — the booth's re-record path:
 *      the uploaded WAV is archived as a raw, mastered by processRecordingBuffer, put through the booth's
 *      speech, boundary and ROOM-QUALITY gates (a cleaned take that would not pass as a fresh booth take is
 *      refused and the slot left as it was), uploaded to a NEW mastered key, and swapped in by
 *      swapClipInPlace (revision bump + course_audio_revisions rollback ledger), governed by Popty's
 *      db-load-gate. The original raw and old mastered object are never touched.
 *  3 · THE CLEANED BYTES ARE A REVISION OF THE TAKE (cs #74·AO). The upload carries reclean_of; the
 *      server files the result as a new revision of that take (whole identity inherited, the source
 *      take superseded by it, original row and bytes kept for rollback), so the engine files from the
 *      cleaned revision and a re-file cannot put the uncleaned take back. A later re-clean follows the
 *      chain to the current revision and still cleans from the untouched raw.
 *  4 · Reads: the plan reads the nightly copy (worker pg default); the live slot check is one small REST
 *      read per slot. Resumable via --checkpoint; --limit applies after it, so slices walk the list.
 *
 * USAGE (from a Popty checkout, AWS + Supabase env loaded)
 *   node tools/audio/take-reclean.cjs --takes=ops/builtin-mic-cleanup/catrin-2026-11-24-takes.tsv \
 *     [--limit=N] [--keep=<dir>]                               # dry run: plan + render + master, no writes
 *   ... --apply --checkpoint=<file.jsonl> --log=<file.jsonl>     # for real
 * The takes file is take-capture-record.cjs --rows output: col 2 = take uuid, col 8 = raw/<uuid>.webm.
 */
'use strict'

const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env.psql') })
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') })
require('../../services/shared/db-load-gate.cjs').install('take-reclean')
const fs = require('fs')
const os = require('os')
const { execFile } = require('child_process')
const { promisify } = require('util')
const run = promisify(execFile)

const CHAIN_DIR = path.join(__dirname, '..', '..', 'ops', 'builtin-mic-cleanup')
const POPTY = process.env.POPTY_URL || 'http://localhost:3470'
const GUARD_DB = -45
const LEAD_FROM = 0.02
const LEAD_TO = 0.35

/** The tracking-only chain: the gentle chain with its learned-profile stage swapped out. Pure. */
function trackingOnly (gentle) {
  return gentle
    .replace(/asendcmd=c='[^']*',/, '')
    .replace(/afftdn=nr=24:nf=-50:tn=1/, 'afftdn=nr=20:nf=-60:tn=1')
}

/** Loudest 50 ms RMS frame (dBFS) of a mono f32 sample array between from..to seconds. Pure. */
function leadInPeakDb (samples, rate, from = LEAD_FROM, to = LEAD_TO) {
  const n = Math.round(rate * 0.05)
  const a = Math.round(from * rate)
  const b = Math.min(samples.length, Math.round(to * rate))
  let peak = 0
  for (let i = a; i + n <= b; i += n) {
    let s = 0
    for (let j = i; j < i + n; j++) s += samples[j] * samples[j]
    peak = Math.max(peak, Math.sqrt(s / n))
  }
  return 20 * Math.log10(peak + 1e-9)
}

/** Parse the takes TSV into [{uuid, raw}]. Pure. */
function parseTakes (text) {
  return text.split('\n').filter((l) => l.trim()).map((l) => {
    const c = l.split('\t')
    return { uuid: c[1], raw: c[7] || null }
  }).filter((t) => t.uuid)
}

/** Choose the clip rows a take may replace: only rows still pointing at this take's own key. Pure. */
function liveSlotsFor (take, rows) {
  return rows.filter((r) => take.s3Key && r.s3_key === take.s3Key)
}

async function main () {
  const arg = (n, d) => {
    const a = process.argv.find((x) => x.startsWith(`--${n}=`))
    return a ? a.split('=').slice(1).join('=') : d
  }
  const flag = (n) => process.argv.includes(`--${n}`)
  const apply = flag('apply')
  const takesFile = arg('takes')
  const limit = parseInt(arg('limit', '0'), 10) || null
  const concurrency = parseInt(arg('concurrency', '2'), 10)
  const checkpointFile = arg('checkpoint')
  const logFile = arg('log')
  const keepDir = arg('keep')
  const agent = arg('agent', 'cs-12ao-take-reclean')
  if (!takesFile) { console.error('FAILED: --takes=<tsv> is required'); process.exit(1) }

  const { connect } = require('../../services/shared/agent-db.cjs')
  const { createClient } = require('@supabase/supabase-js')
  const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3')
  const audioProcessor = require('../../services/audio-processor.cjs')
  const { loadCheckpoint, mapLimit } = require('./fleet-remaster.cjs')

  const gentle = fs.readFileSync(path.join(CHAIN_DIR, 'chain-gentle.txt'), 'utf8').trim()
  const tracking = trackingOnly(gentle)
  const bucket = process.env.S3_AUDIO_BUCKET || process.env.S3_BUCKET || 'ssi-audio-stage'
  const s3 = new S3Client({ region: process.env.AWS_REGION || 'eu-west-1' })
  const supabase = apply ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY) : null

  const done = loadCheckpoint(checkpointFile)
  let takes = parseTakes(fs.readFileSync(takesFile, 'utf8')).filter((t) => !done.has(t.uuid))
  if (limit) takes = takes.slice(0, limit)

  // ── PLAN: each take's own provenance (its mastered key and course), then the clip rows on those keys.
  const pg = await connect()
  const byUuid = new Map(takes.map((t) => [t.uuid, t]))
  try {
    const ids = [...byUuid.keys()]
    for (let i = 0; i < ids.length; i += 200) {
      const { rows } = await pg.query(
        'SELECT audio_uuid, recording_device, quality_notes FROM recording_provenance WHERE audio_uuid = ANY($1)',
        [ids.slice(i, i + 200)])
      for (const r of rows) {
        const t = byUuid.get(String(r.audio_uuid)) || byUuid.get(String(r.audio_uuid).toUpperCase())
        if (!t) continue
        let q = {}; try { q = JSON.parse(r.quality_notes || '{}') || {} } catch {}
        Object.assign(t, { revision: String(r.audio_uuid), supersededBy: q.superseded_by || null, s3Key: q.s3_key || null, course: q.course_code || null, cadence: q.cadence || null, device: r.recording_device || null, raw: q.raw_s3_key || t.raw })
      }
    }
    // FOLLOW THE RE-CLEAN CHAIN (cs #74·AO). A take re-cleaned before is superseded by its cleaned
    // revision, which now holds the clip. Walk superseded_by while the successor is a re-clean of it
    // (recleaned_from), never past a real retake, so a second re-clean replaces the CURRENT revision
    // and still cleans from the speaker's untouched raw (the revision inherits raw_s3_key).
    let frontier = takes.filter((t) => t.s3Key)
    for (let hop = 0; hop < 10 && frontier.length; hop++) {
      const nextIds = [...new Set(frontier.map((t) => t.supersededBy).filter(Boolean))]
      if (!nextIds.length) break
      const succ = new Map()
      for (let i = 0; i < nextIds.length; i += 200) {
        const { rows } = await pg.query('SELECT audio_uuid, quality_notes FROM recording_provenance WHERE audio_uuid = ANY($1)', [nextIds.slice(i, i + 200)])
        for (const r of rows) { let q = {}; try { q = JSON.parse(r.quality_notes || '{}') || {} } catch {} succ.set(String(r.audio_uuid), q) }
      }
      frontier = frontier.filter((t) => {
        const q = t.supersededBy && succ.get(String(t.supersededBy))
        if (!q || !q.recleaned_from || String(q.recleaned_from).toLowerCase() !== String(t.revision).toLowerCase()) return false
        Object.assign(t, { revision: t.supersededBy, s3Key: q.s3_key || null, supersededBy: q.superseded_by || null })
        return true
      })
    }
    const courses = [...new Set(takes.map((t) => t.course).filter(Boolean))]
    const keys = takes.map((t) => t.s3Key).filter(Boolean)
    const rowsByKey = new Map()
    for (let i = 0; i < keys.length; i += 200) {
      const { rows } = await pg.query(
        'SELECT id, course_code, s3_key, audio_revision, text, role, voice_id FROM course_audio WHERE course_code = ANY($1::text[]) AND s3_key = ANY($2::text[])',
        [courses, keys.slice(i, i + 200)])
      for (const r of rows) rowsByKey.set(r.s3_key, [...(rowsByKey.get(r.s3_key) || []), r])
    }
    for (const t of takes) t.slots = liveSlotsFor(t, rowsByKey.get(t.s3Key) || [])
  } finally { await pg.end() }

  const plan = { takes: takes.length, withLiveSlot: takes.filter((t) => t.slots.length).length,
    noProvenance: takes.filter((t) => !t.s3Key).length, noRaw: takes.filter((t) => !t.raw).length,
    slowCadence: takes.filter((t) => t.cadence === 'slow').length }
  console.error(`[reclean] plan ${JSON.stringify(plan)}; ${done.size} already done; mode ${apply ? 'APPLY (via Popty upload route)' : 'DRY RUN'}`)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'take-reclean-'))
  if (keepDir) fs.mkdirSync(keepDir, { recursive: true })
  const stats = { considered: 0, notLive: 0, guarded: 0, swapped: 0, wouldSwap: 0, drift: 0, refused: 0, failed: 0 }
  const append = (file, o) => { if (file) fs.appendFileSync(file, JSON.stringify(o) + '\n') }

  await mapLimit(takes, concurrency, async (t, i) => {
    stats.considered++
    const base = path.join(tmp, String(i))
    try {
      if (!t.slots.length) {
        stats.notLive++
        const why = !t.s3Key ? 'no provenance s3_key' : t.cadence === 'slow' ? 'slow cadence (never a clip)' : 'no clip row still on this take (re-recorded or unfiled)'
        append(logFile, { uuid: t.uuid, action: 'skip', why }); append(checkpointFile, { id: t.uuid, action: 'skip' })
        return
      }
      if (!t.raw) throw new Error('no raw key')
      const obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: t.raw }))
      const chunks = []; for await (const c of obj.Body) chunks.push(c)
      fs.writeFileSync(base + '.raw', Buffer.concat(chunks))

      const pcm = await run('ffmpeg', ['-nostdin', '-v', 'error', '-i', base + '.raw', '-t', '0.4', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { encoding: 'buffer', maxBuffer: 1 << 24 })
      const b = pcm.stdout
      const samples = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + Math.floor(b.length / 4) * 4))
      const leadDb = Math.round(leadInPeakDb(samples, 48000) * 10) / 10
      const useGuard = leadDb > GUARD_DB
      if (useGuard) stats.guarded++
      const chain = useGuard ? 'tracking-only' : 'gentle'

      await run('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', base + '.raw', '-ac', '1', '-ar', '48000', '-af', useGuard ? tracking : gentle, base + '.wav'])
      const wav = fs.readFileSync(base + '.wav')
      const rec = { uuid: t.uuid, leadDb, chain, raw: t.raw, oldS3Key: t.s3Key }

      if (!apply) {
        const m = await audioProcessor.processRecordingBuffer(wav, { inputFormat: 'wav' })
        if (keepDir) fs.writeFileSync(path.join(keepDir, `${t.uuid}.mp3`), m.buffer)
        stats.wouldSwap += t.slots.length
        append(logFile, { ...rec, slots: t.slots.map((s) => s.id), action: 'would-swap' })
        return
      }

      const out = []
      for (const slot of t.slots) {
        // Live check right before the write: still this take's bytes, same revision? Else leave it.
        const { data: now } = await supabase.from('course_audio').select('id, s3_key, audio_revision').eq('id', slot.id).single()
        if (!now || now.s3_key !== t.s3Key || (now.audio_revision ?? 1) !== (slot.audio_revision ?? 1)) {
          stats.drift++; out.push({ id: slot.id, action: 'abort-drift', now: now && now.s3_key }); continue
        }
        const res = await fetch(`${POPTY}/api/production/${encodeURIComponent(slot.course_code)}/recording/upload`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-agent-id': agent },
          body: JSON.stringify({
            uuid: slot.id,
            audioData: wav.toString('base64'),
            mimeType: 'audio/wav',
            metadata: { text: slot.text, role: slot.role, voiceId: slot.voice_id },
            provenance: {
              // Filed server-side as a REVISION of this take; refused 409 if the clip no longer holds it.
              reclean_of: t.revision || t.uuid,
              recorded_by: `${agent} (Catrin's ${t.uuid}, cleaned)`,
              mode: 'reclean',
              recording_device: `${t.device || 'unknown'} · cleaned:${chain} from ${t.raw} (cs #12·AO)`,
            },
          }),
        })
        const body = await res.json().catch(() => ({}))
        if (res.ok && body && body.success) { stats.swapped++; out.push({ id: slot.id, action: 'swapped', s3Key: body.s3Key || null }) }
        else if (res.status === 422 || (res.status === 409 && String((body && body.reason) || '').startsWith('reclean_source'))) { stats.refused++; out.push({ id: slot.id, action: 'refused-by-booth-gate', status: res.status, reason: body.reason || body.error, detail: body.detail || null }) }
        else throw new Error(`upload ${res.status}: ${(body && (body.error || JSON.stringify(body))) || ''}`.slice(0, 300))
      }
      append(logFile, { ...rec, slots: out })
      append(checkpointFile, { id: t.uuid, action: 'done' })
    } catch (e) {
      stats.failed++
      append(logFile, { uuid: t.uuid, action: 'failed', error: e.message })
      console.error(`[reclean] FAILED ${t.uuid}: ${e.message}`)
    } finally {
      for (const ext of ['.raw', '.wav']) { try { fs.unlinkSync(base + ext) } catch {} }
      if (stats.considered % 100 === 0) console.error(`[reclean] ${stats.considered}/${takes.length} ${JSON.stringify(stats)}`)
    }
  })

  fs.rmSync(tmp, { recursive: true, force: true })
  console.log(`${apply ? 'APPLIED' : 'DRY RUN'} ${JSON.stringify({ plan, stats })}`)
}

module.exports = { trackingOnly, leadInPeakDb, parseTakes, liveSlotsFor }
if (require.main === module) main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1) })
