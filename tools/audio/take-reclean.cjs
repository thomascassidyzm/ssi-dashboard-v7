#!/usr/bin/env node
/**
 * take-reclean.cjs — re-clean human booth takes from their untouched raw bytes with a fixed ffmpeg
 * chain, re-master through Popty's own take mastering, and swap the result into the live clip,
 * make-before-break. DRY BY DEFAULT. (cs #12·AO, following #5·AO.)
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
 *      overrule a plugged in mic"). A clip row is swapped ONLY if its s3_key is still this take's own
 *      mastered key. A slot that has since been re-recorded (or never held this take — slow cadence is
 *      never filed) is skipped and logged. The drift check repeats that test immediately before writing.
 *  2 · MAKE BEFORE BREAK, NOTHING DELETED. New bytes go to a NEW mastered/<uuid>.mp3, are HEAD-checked,
 *      and only then does `swapClipInPlace` repoint the row, bump audio_revision (so learners holding the
 *      old bytes get the new ones) and write the course_audio_revisions rollback ledger. The raw take and
 *      the old mastered object are untouched.
 *  3 · THE TAKE'S OWN RECORD FOLLOWS. recording_provenance.quality_notes.s3_key is repointed to the cleaned
 *      bytes (old key kept as pre_clean_s3_key), so a later voice-engine filing run cannot revert the swap.
 *  4 · GOVERNED. Every live statement goes through Popty's db-load-gate; DB reads use the agent login
 *      (5 s cap). Resumable via --checkpoint.
 *
 * @db-live-write: swaps built-in-mic take clips to their cleaned bytes (Tom 2 Dec: gentle), versioned, governed, small slices
 *
 * REST reads are capped per process by the worker guard, so run it in slices: --limit applies AFTER the
 * checkpoint, so repeating the same command with --limit=400 walks the list.
 *
 * USAGE (from a Popty checkout with .env/.env.psql)
 *   node tools/audio/take-reclean.cjs --takes=ops/builtin-mic-cleanup/catrin-2026-11-24-takes.tsv \
 *     [--limit=N] [--keep=<dir>]                               # dry run: plan + render, no writes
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
  const concurrency = parseInt(arg('concurrency', '3'), 10)
  const checkpointFile = arg('checkpoint')
  const logFile = arg('log')
  const keepDir = arg('keep')
  const source = arg('source', 'builtin-mic-gentle-reclean-2026-12-02')
  if (!takesFile) { console.error('FAILED: --takes=<tsv> is required'); process.exit(1) }

  const { connect } = require('../../services/shared/agent-db.cjs')
  const { createClient } = require('@supabase/supabase-js')
  const { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3')
  const { v4: uuidv4 } = require('uuid')
  const audioProcessor = require('../../services/audio-processor.cjs')
  const { swapClipInPlace } = require('../../services/shared/audio-revision-swap.cjs')
  const { AUDIO_CACHE_CONTROL } = require('../../services/shared/audio-cache-control.cjs')
  const { loadCheckpoint, mapLimit } = require('./fleet-remaster.cjs')

  const gentle = fs.readFileSync(path.join(CHAIN_DIR, 'chain-gentle.txt'), 'utf8').trim()
  const tracking = trackingOnly(gentle)
  const bucket = process.env.S3_AUDIO_BUCKET || process.env.S3_BUCKET || 'ssi-audio-stage'
  const s3 = new S3Client({ region: process.env.AWS_REGION || 'eu-west-1' })
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY)

  const done = loadCheckpoint(checkpointFile)
  let takes = parseTakes(fs.readFileSync(takesFile, 'utf8')).filter((t) => !done.has(t.uuid))
  if (limit) takes = takes.slice(0, limit)

  // ── READ: each take's own provenance (its mastered key and course), then the clip rows on those keys.
  const pg = await connect()
  const byUuid = new Map(takes.map((t) => [t.uuid, t]))
  try {
    const ids = [...byUuid.keys()]
    for (let i = 0; i < ids.length; i += 200) {
      const { rows } = await pg.query(
        'SELECT audio_uuid, quality_notes FROM recording_provenance WHERE audio_uuid = ANY($1)',
        [ids.slice(i, i + 200)])
      for (const r of rows) {
        const t = byUuid.get(String(r.audio_uuid)) || byUuid.get(String(r.audio_uuid).toUpperCase())
        let q = {}; try { q = JSON.parse(r.quality_notes || '{}') || {} } catch {}
        Object.assign(t, { s3Key: q.s3_key || null, course: q.course_code || null, cadence: q.cadence || null, mode: q.mode || null, raw: q.raw_s3_key || t.raw })
      }
    }
    const courses = [...new Set(takes.map((t) => t.course).filter(Boolean))]
    const keys = takes.map((t) => t.s3Key).filter(Boolean)
    const rowsByKey = new Map()
    for (let i = 0; i < keys.length; i += 200) {
      const { rows } = await pg.query(
        'SELECT id, course_code, s3_key, audio_revision, duration_ms FROM course_audio WHERE course_code = ANY($1::text[]) AND s3_key = ANY($2::text[])',
        [courses, keys.slice(i, i + 200)])
      for (const r of rows) rowsByKey.set(r.s3_key, [...(rowsByKey.get(r.s3_key) || []), r])
    }
    for (const t of takes) t.slots = liveSlotsFor(t, rowsByKey.get(t.s3Key) || [])
  } finally { await pg.end() }

  const todo = takes
  const plan = { takes: takes.length, withLiveSlot: takes.filter((t) => t.slots.length).length,
    noProvenance: takes.filter((t) => !t.s3Key).length, noRaw: takes.filter((t) => !t.raw).length,
    slowCadence: takes.filter((t) => t.cadence === 'slow').length }
  console.error(`[reclean] plan ${JSON.stringify(plan)}; ${done.size} already done; mode ${apply ? 'APPLY (writes)' : 'DRY RUN'}`)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'take-reclean-'))
  if (keepDir) fs.mkdirSync(keepDir, { recursive: true })
  const stats = { considered: 0, notLive: 0, guarded: 0, swapped: 0, wouldSwap: 0, drift: 0, failed: 0 }
  const append = (file, o) => { if (file) fs.appendFileSync(file, JSON.stringify(o) + '\n') }

  await mapLimit(todo, concurrency, async (t, i) => {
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
      const samples = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4))
      const leadDb = Math.round(leadInPeakDb(samples, 48000) * 10) / 10
      const useGuard = leadDb > GUARD_DB
      if (useGuard) stats.guarded++

      await run('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', base + '.raw', '-ac', '1', '-ar', '48000', '-af', useGuard ? tracking : gentle, base + '.wav'])
      const m = await audioProcessor.processRecordingBuffer(fs.readFileSync(base + '.wav'), { inputFormat: 'wav' })
      const mastered = m.buffer
      fs.writeFileSync(base + '.mp3', mastered)
      const pr = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', base + '.mp3'])
      const durationMs = Math.round(parseFloat(pr.stdout) * 1000) || null
      if (keepDir) fs.copyFileSync(base + '.mp3', path.join(keepDir, `${t.uuid}.mp3`))
      const rec = { uuid: t.uuid, leadDb, chain: useGuard ? 'tracking-only' : 'gentle', durationMs, slots: t.slots.map((s) => s.id), oldS3Key: t.s3Key }

      if (!apply) { stats.wouldSwap += t.slots.length; append(logFile, { ...rec, action: 'would-swap' }); return }

      const newKey = `mastered/${uuidv4().toUpperCase()}.mp3`
      await s3.send(new PutObjectCommand({ Bucket: bucket, Key: newKey, Body: mastered, ContentType: 'audio/mpeg', CacheControl: AUDIO_CACHE_CONTROL }))
      const out = []
      for (const slot of t.slots) {
        const { data: now } = await supabase.from('course_audio').select('id, s3_key, audio_revision').eq('id', slot.id).single()
        if (!now || now.s3_key !== t.s3Key || (now.audio_revision ?? 1) !== (slot.audio_revision ?? 1)) {
          stats.drift++; out.push({ id: slot.id, action: 'abort-drift', now: now && now.s3_key }); continue
        }
        const sw = await swapClipInPlace({
          supabase, audioId: slot.id, newS3Key: newKey, durationMs, fileSizeBytes: mastered.length,
          source, acceptedBy: 'tom: gentle (cs #5·AO listening page, 2026-12-02)',
          reason: `built-in-mic take ${t.uuid} re-cleaned from ${t.raw} (${rec.chain}, lead-in ${leadDb} dBFS)`,
          verifyObject: async (k) => { try { await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: k })); return true } catch { return false } },
        })
        stats.swapped++; out.push({ id: slot.id, action: 'swapped', revision: sw.revision })
      }
      // Keep the take's own record on the cleaned bytes too: the voice engine re-files natural takes from
      // provenance s3_key (voice-engine/db.cjs upsertHumanCourseAudio), so without this a later synthesis
      // run would quietly put the uncleaned bytes back. Additive: the old key is kept as pre_clean_s3_key.
      if (out.some((o) => o.action === 'swapped')) {
        const { data: pv } = await supabase.from('recording_provenance').select('audio_uuid, quality_notes').eq('audio_uuid', t.uuid).single()
        let q = null; try { q = JSON.parse(pv && pv.quality_notes) } catch {}
        if (q && q.s3_key === t.s3Key) {
          const nq = { ...q, s3_key: newKey, pre_clean_s3_key: t.s3Key, cleaned_by: source }
          const { error } = await supabase.from('recording_provenance').update({ quality_notes: JSON.stringify(nq) }).eq('audio_uuid', t.uuid)
          rec.provenance = error ? `failed: ${error.message}` : 'repointed'
        } else rec.provenance = 'left (s3_key moved)'
      }
      append(logFile, { ...rec, newS3Key: newKey, slots: out })
      append(checkpointFile, { id: t.uuid, action: 'done' })
    } catch (e) {
      stats.failed++
      append(logFile, { uuid: t.uuid, action: 'failed', error: e.message })
      console.error(`[reclean] FAILED ${t.uuid}: ${e.message}`)
    } finally {
      for (const ext of ['.raw', '.wav', '.mp3']) { try { fs.unlinkSync(base + ext) } catch {} }
      if (stats.considered % 100 === 0) console.error(`[reclean] ${stats.considered}/${todo.length} ${JSON.stringify(stats)}`)
    }
  })

  fs.rmSync(tmp, { recursive: true, force: true })
  console.log(`${apply ? 'APPLIED' : 'DRY RUN'} ${JSON.stringify({ plan, stats })}`)
}

module.exports = { trackingOnly, leadInPeakDb, parseTakes, liveSlotsFor }
if (require.main === module) main().catch((e) => { console.error(`FAILED: ${e.message}`); process.exit(1) })
