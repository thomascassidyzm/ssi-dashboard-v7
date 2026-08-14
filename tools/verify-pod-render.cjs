#!/usr/bin/env node
/**
 * verify-pod-render — prove a finished pod render clip by clip.
 *
 * READ-ONLY. Fetches, decodes and measures; writes nothing to the database,
 * uploads nothing, deletes nothing. It is an OUTPUT CHECK over a finished
 * render, never a selector — nothing here decides what to re-render.
 *
 * Written 2026-08-14 for the scoped spa_for_eng render (music +
 * travel-situations). The four questions it answers per clip are the four the
 * make-before-break rule asks before a clip is allowed to count as delivered:
 *
 *   ALIVE      — the object s3_key names is really in the bucket (HEAD 200),
 *                and course_audio's byte count agrees with the object's.
 *   VOICE      — course_audio.voice_id equals the voice the LIVE cast resolves
 *                for that sentence's speaker on that track. This is the check
 *                that catches a silent xAI→Azure fallback: the clip plays fine,
 *                it is simply not the voice Tom approved.
 *   DECODABLE  — ffprobe reads a real audio stream with a positive duration.
 *   NOT TRUNCATED — duration against a Theil–Sen fit of duration~chars built
 *                from THIS RUN's own clips, per (voice, track). A clip far
 *                below its own cohort's line is a clipped or rushed take.
 *                Short texts are measured but never failed (the intercept
 *                dominates), same rule as tools/audio-pace-gate.cjs.
 *
 * ASR veracity is deliberately NOT run here for every clip. The standing
 * graduated-sampling policy (Tom, 2026-08-13, commit d24a7473) is ~10% on the
 * first course of a run, and it is a check on the RUN, not on individual clips.
 * Pass --asr-rate to take that sample; selection is every-Nth by design so
 * "sampled clean" is reproducible afterwards rather than a lucky draw.
 *
 * Usage:
 *   node tools/verify-pod-render.cjs spa_for_eng \
 *     --pods spa_for_eng:music,spa_for_eng:travel-situations \
 *     --out docs/pods/spa-scoped-render-verification-2026-08-14.json
 *   [--asr-rate 0.10] [--concurrency 8] [--since <ISO timestamp>]
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') })

const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const { promisify } = require('util')
const execFileP = promisify(execFile)
const { createClient } = require('@supabase/supabase-js')

const arg = (f, d = null) => {
  const i = process.argv.indexOf(f)
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : d
}

const COURSE = process.argv[2]
if (!COURSE) {
  console.error('usage: verify-pod-render.cjs <course_code> --pods <id,id> [--out f] [--asr-rate 0.10]')
  process.exit(1)
}
const POD_IDS = (arg('--pods') || '').split(',').map(s => s.trim()).filter(Boolean)
const OUT = arg('--out') || path.join(__dirname, '..', 'docs', 'pods', `${COURSE}-render-verification.json`)
const ASR_RATE = parseFloat(arg('--asr-rate', '0')) || 0
const CONCURRENCY = Math.max(1, parseInt(arg('--concurrency', '8'), 10))
const SINCE = arg('--since')

const S3_BUCKET = process.env.S3_BUCKET || 'ssi-audio-stage'
const AWS_REGION = process.env.AWS_REGION || 'eu-west-2'
const s3Url = (courseCode, uuid) =>
  `https://${S3_BUCKET}.s3.${AWS_REGION}.amazonaws.com/${courseCode}/${uuid}.mp3`

const supabase = createClient(
  (process.env.SUPABASE_URL || '').trim(),
  (process.env.SUPABASE_SERVICE_KEY || '').trim(),
  { auth: { persistSession: false, autoRefreshToken: false } },
)

// ── Cast resolution ─────────────────────────────────────────────────────────
// Mirrors resolvePodSpeakerVoice in phase8: canonical (parens-stripped) speaker
// name first, then the raw key for legacy pods, then _default.
const canonical = (name) => String(name || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim()

function resolveCastVoice(podSpeakers, speaker, track) {
  const m = podSpeakers || {}
  const entry = m[canonical(speaker)] || m[speaker] || m._default || null
  if (!entry) return null
  const side = track === 'target' ? (entry.target || entry) : (entry.known || null)
  if (!side) return null
  return {
    voice_id: side.voice_id || side.voiceId || null,
    provider: side.provider || null,
    locale: side.locale || null,
  }
}

// ── Per-clip probes ─────────────────────────────────────────────────────────
async function headObject(url) {
  try {
    const r = await fetch(url, { method: 'HEAD' })
    return { ok: r.ok, status: r.status, bytes: Number(r.headers.get('content-length')) || null }
  } catch (e) {
    return { ok: false, status: 0, bytes: null, error: e.message }
  }
}

async function probeAudio(url) {
  const tmp = path.join(os.tmpdir(), `podverify-${Math.abs(hashStr(url))}.mp3`)
  try {
    const r = await fetch(url)
    if (!r.ok) return { ok: false, reason: `fetch ${r.status}` }
    const buf = Buffer.from(await r.arrayBuffer())
    fs.writeFileSync(tmp, buf)
    const { stdout } = await execFileP('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration',
      '-select_streams', 'a:0', '-show_entries', 'stream=codec_type',
      '-of', 'json', tmp,
    ])
    const j = JSON.parse(stdout)
    const dur = parseFloat(j.format && j.format.duration)
    const hasAudio = (j.streams || []).some(s => s.codec_type === 'audio')
    if (!hasAudio) return { ok: false, reason: 'no audio stream', bytes: buf.length }
    if (!(dur > 0)) return { ok: false, reason: 'zero duration', bytes: buf.length }
    return { ok: true, duration_s: dur, bytes: buf.length, path: tmp }
  } catch (e) {
    return { ok: false, reason: e.message }
  }
}

function hashStr(s) {
  let h = 0
  for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0 }
  return h
}

// ── Theil–Sen fit of duration ~ chars, per cohort ───────────────────────────
// Median of pairwise slopes: a handful of bad takes in the cohort cannot drag
// the line the way least squares would.
function theilSen(points) {
  if (points.length < 8) return null
  const slopes = []
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const dx = points[j].x - points[i].x
      if (dx === 0) continue
      slopes.push((points[j].y - points[i].y) / dx)
    }
  }
  if (!slopes.length) return null
  const b = median(slopes)
  const a = median(points.map(p => p.y - b * p.x))
  return { a, b }
}

const median = (xs) => {
  const s = [...xs].sort((p, q) => p - q)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const percentile = (xs, p) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.max(0, Math.min(s.length - 1, Math.floor(p * s.length)))]
}

const MIN_CHARS = 8
const RESIDUAL_FLOOR = -0.15

// ── Main ────────────────────────────────────────────────────────────────────
async function main() {
  let podQ = supabase.from('listening_pods').select('*').eq('course_code', COURSE)
  if (POD_IDS.length) podQ = podQ.in('id', POD_IDS)
  const { data: pods, error: podErr } = await podQ
  if (podErr) throw podErr

  const { data: sentences, error: sErr } = await supabase
    .from('listening_pod_sentences')
    .select('id,pod_id,speaker,target_text,known_text,target_audio_id,known_audio_id')
    .in('pod_id', pods.map(p => p.id))
    .order('pod_id').order('global_order')
  if (sErr) throw sErr

  const podById = Object.fromEntries(pods.map(p => [p.id, p]))

  // Every clip this render was supposed to produce, both tracks.
  const clips = []
  for (const s of sentences) {
    for (const track of ['target', 'known']) {
      const audioId = track === 'target' ? s.target_audio_id : s.known_audio_id
      const text = track === 'target' ? s.target_text : s.known_text
      clips.push({
        sentence_id: s.id, pod_id: s.pod_id, speaker: s.speaker, track,
        audio_id: audioId, text: text || '',
        expected: resolveCastVoice(podById[s.pod_id].speakers, s.speaker, track),
      })
    }
  }

  // Pull the course_audio rows for every linked clip.
  const ids = clips.map(c => c.audio_id).filter(Boolean)
  const rows = {}
  // 100 at a time: PostgREST puts `.in()` in the query string, and a 500-uuid
  // list overflows the response header limit on the way back.
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from('course_audio')
      .select('id,voice_id,s3_key,duration_ms,file_size_bytes,text,created_at')
      .in('id', ids.slice(i, i + 100))
    if (error) throw error
    for (const r of data) rows[r.id] = r
  }

  const scope = SINCE
    ? clips.filter(c => c.audio_id && rows[c.audio_id] && rows[c.audio_id].created_at >= SINCE)
    : clips.filter(c => c.audio_id)

  const unlinked = clips.filter(c => !c.audio_id)

  console.log(`${clips.length} clip slots, ${scope.length} in verification scope, ${unlinked.length} unlinked`)

  // Probe every in-scope clip.
  const results = []
  let done = 0
  async function worker(items) {
    for (const c of items) {
      const row = rows[c.audio_id]
      const r = { ...c, voice_id: row ? row.voice_id : null, chars: (c.text || '').length }
      if (!row) {
        r.status = 'FAIL'; r.reasons = ['audio row missing']
        results.push(r); continue
      }
      const reasons = []

      // ALIVE
      const url = row.s3_key
        ? `https://${S3_BUCKET}.s3.${AWS_REGION}.amazonaws.com/${row.s3_key}`
        : s3Url(COURSE, row.id)
      const head = await headObject(url)
      r.url = url
      r.alive = head.ok
      if (!head.ok) reasons.push(`s3 ${head.status || head.error}`)
      if (head.ok && row.file_size_bytes && head.bytes && Math.abs(head.bytes - row.file_size_bytes) > 64) {
        reasons.push(`bytes ${head.bytes} != ledger ${row.file_size_bytes}`)
      }

      // VOICE
      // course_audio.voice_id is written two ways on this estate: bare
      // (`bedd6226`, older rows) and provider-qualified (`xai_bedd6226`, what
      // the pod renderer writes now). Both name the same voice, so compare on
      // the voice and check the provider separately rather than treating the
      // prefix as a mismatch — that would flag every clip this run produced.
      const want = c.expected && c.expected.voice_id
      const wantProvider = c.expected && c.expected.provider
      const stored = row.voice_id || ''
      const m = /^(xai|azure|elevenlabs|google)_(.+)$/.exec(stored)
      const storedVoice = m ? m[2] : stored
      const storedProvider = m ? m[1] : null
      r.expected_voice_id = want
      r.stored_voice = storedVoice
      r.stored_provider = storedProvider
      r.voice_ok = !!(want && storedVoice === want)
      if (want && storedVoice !== want) reasons.push(`voice ${stored} != cast ${want}`)
      if (want && storedProvider && wantProvider && storedProvider !== wantProvider) {
        reasons.push(`provider ${storedProvider} != cast ${wantProvider} — Azure fallback?`)
      }
      if (!want) reasons.push('cast has no voice for this speaker/track')

      // DECODABLE
      if (head.ok) {
        const probe = await probeAudio(url)
        r.decodable = probe.ok
        if (!probe.ok) reasons.push(`decode: ${probe.reason}`)
        else {
          r.duration_s = probe.duration_s
          if (probe.path) { try { fs.unlinkSync(probe.path) } catch (_) {} }
        }
      } else {
        r.decodable = false
      }

      r.reasons = reasons
      r.status = reasons.length ? 'FAIL' : 'PASS'
      results.push(r)
      if (++done % 100 === 0) console.log(`  probed ${done}/${scope.length}`)
    }
  }
  const buckets = Array.from({ length: CONCURRENCY }, () => [])
  scope.forEach((c, i) => buckets[i % CONCURRENCY].push(c))
  await Promise.all(buckets.map(b => worker(b)))

  // TRUNCATION — per (voice, track) cohort, fitted on this run's own clips.
  const cohorts = {}
  for (const r of results) {
    if (!r.decodable || !r.duration_s) continue
    const key = `${r.voice_id}|${r.track}`
    ;(cohorts[key] = cohorts[key] || []).push(r)
  }
  const paceReport = {}
  for (const [key, members] of Object.entries(cohorts)) {
    const pts = members.filter(m => m.chars >= MIN_CHARS).map(m => ({ x: m.chars, y: m.duration_s }))
    const fit = theilSen(pts)
    if (!fit) { paceReport[key] = { clips: members.length, fitted: false, note: 'cohort too small to fit' }; continue }
    const residuals = []
    for (const m of members) {
      const pred = fit.a + fit.b * m.chars
      m.pace_residual = pred > 0 ? +(((m.duration_s - pred) / pred).toFixed(4)) : null
      if (m.chars >= MIN_CHARS && m.pace_residual !== null) residuals.push(m.pace_residual)
    }
    const threshold = Math.min(RESIDUAL_FLOOR, percentile(residuals, 0.02) ?? RESIDUAL_FLOOR)
    let flagged = 0
    for (const m of members) {
      if (m.chars < MIN_CHARS || m.pace_residual === null) { m.pace = 'not_measured'; continue }
      if (m.pace_residual < threshold) {
        m.pace = 'TRUNCATED?'; m.reasons.push(`pace residual ${m.pace_residual} < ${threshold.toFixed(4)}`)
        m.status = 'FAIL'; flagged++
      } else m.pace = 'ok'
    }
    paceReport[key] = {
      clips: members.length, fitted: true,
      model: { intercept_s: +fit.a.toFixed(4), s_per_char: +fit.b.toFixed(5) },
      threshold: +threshold.toFixed(4), flagged,
    }
  }

  // ASR — graduated sample, every-Nth, reproducible.
  let asr = { policy: 'graduated sampling (Tom 2026-08-13)', rate: ASR_RATE, sampled: 0, pass: 0, fail: 0, details: [] }
  if (ASR_RATE > 0) {
    const veracity = require('../services/audio-veracity.cjs')
    const passing = results.filter(r => r.status === 'PASS' && r.decodable)
    const stride = Math.max(1, Math.round(1 / ASR_RATE))
    const sample = passing.filter((_, i) => i % stride === 0)
    console.log(`ASR sample: every ${stride}th of ${passing.length} → ${sample.length} clips`)
    for (const m of sample) {
      try {
        const resp = await fetch(m.url)
        const buf = Buffer.from(await resp.arrayBuffer())
        const v = await veracity.checkAudioVeracity(buf, m.text, m.track === 'target' ? 'spa' : 'eng')
        // pass === null means the gate could not look (whisper missing, gate
        // off). That is 'unchecked' and is meant to be alarming — it is never
        // folded into pass, and never into fail either.
        if (v.pass === null) {
          asr.unchecked = (asr.unchecked || 0) + 1
          asr.details.push({ audio_id: m.audio_id, track: m.track, verdict: 'unchecked', reason: v.reason })
        } else {
          asr.sampled++
          if (v.pass) asr.pass++
          else { asr.fail++; m.status = 'FAIL'; m.reasons.push(`asr: ${v.reason} (cer ${v.cer})`) }
          asr.details.push({ audio_id: m.audio_id, track: m.track, verdict: v.pass ? 'pass' : 'fail', reason: v.reason, cer: v.cer, heard: v.decode && v.decode.text, text: m.text })
        }
      } catch (e) {
        asr.details.push({ audio_id: m.audio_id, track: m.track, verdict: 'unchecked', error: e.message })
      }
    }
  }

  const pass = results.filter(r => r.status === 'PASS')
  const fail = results.filter(r => r.status === 'FAIL')
  const report = {
    course_code: COURSE,
    pods: POD_IDS,
    generated_at: new Date().toISOString(),
    clip_slots: clips.length,
    unlinked: unlinked.length,
    verified: results.length,
    pass: pass.length,
    fail: fail.length,
    voice_mismatches: results.filter(r => r.voice_ok === false).length,
    dead_on_s3: results.filter(r => r.alive === false).length,
    undecodable: results.filter(r => r.decodable === false).length,
    pace: paceReport,
    asr,
    failures: fail.map(r => ({
      audio_id: r.audio_id, sentence_id: r.sentence_id, pod_id: r.pod_id,
      speaker: r.speaker, track: r.track, voice_id: r.voice_id,
      expected_voice_id: r.expected_voice_id, chars: r.chars,
      duration_s: r.duration_s, pace_residual: r.pace_residual,
      text: r.text, reasons: r.reasons,
    })),
    unlinked_slots: unlinked.map(u => ({ sentence_id: u.sentence_id, pod_id: u.pod_id, track: u.track, speaker: u.speaker })),
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2))
  console.log(`\n${pass.length} PASS / ${fail.length} FAIL / ${unlinked.length} unlinked → ${OUT}`)
  for (const [k, v] of Object.entries(paceReport)) console.log(`  pace ${k}: ${JSON.stringify(v)}`)
  if (ASR_RATE > 0) console.log(`  asr: ${asr.pass} pass / ${asr.fail} fail of ${asr.sampled} sampled`)
}

main().catch(e => { console.error(e); process.exit(1) })
