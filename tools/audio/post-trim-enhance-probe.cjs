#!/usr/bin/env node
/**
 * post-trim-enhance-probe.cjs — cs #9·AP. Masters a voice's raw booth takes twice through Popty's own
 * processRecordingBuffer: once as the booth does today (trim -> highpass/limiter -> phone EQ -> capped
 * loudness), once with Resemble Enhance (full) on the trimmed phrase only (services/shared/post-trim-enhance.cjs).
 * Times every enhance, optionally times one whole-raw enhance for comparison, and writes listening-matched WAVs
 * plus a manifest for clip-page.cjs. WRITES NO COURSE AUDIO: evidence directory only.
 *
 * Reads: Popty's latest-takes route (signed agent, takes:read, via tools/agent-admin/call.cjs) and the raw
 * originals in S3 (through the mastered object's rawkey metadata, s3-production-service). No database code.
 *
 *   node tools/audio/post-trim-enhance-probe.cjs --voice human_dan_cym_s --ids <audioId,...> \
 *     [--device '<recording device string>'] [--whole-raw <audioId>] [--out <dir>]
 *
 * Listening-only, pre-mastering A/B (no device overrides, at most ten takes):
 *   node tools/audio/post-trim-enhance-probe.cjs --offline-preview --voice human_aran_cym_n \
 *     --name Aran --count 10 --out /absolute/evidence/directory
 */
'use strict'

const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') })
const fs = require('fs')
const crypto = require('crypto')
const { execFileSync, spawnSync } = require('child_process')
const s3 = require('../../services/s3-production-service.cjs')
const ap = require('../../services/audio-processor.cjs')
const { enhanceWav, ENHANCE_SETTINGS } = require('../../services/shared/post-trim-enhance.cjs')
const { evidencePath } = require('../lib/evidence-path.cjs')

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d }
const voice = arg('voice', 'human_dan_cym_s')
const ids = String(arg('ids', '')).split(',').filter(Boolean)
const wholeRawId = arg('whole-raw', null)
const out = arg('out', path.dirname(evidencePath(`ops/dan-enhance-post-trim/${new Date().toISOString().slice(0, 10)}/x`)))
const AGENT = arg('agent', 'popty-9ap-enhance')
const TARGET_SPEECH_DB = -20
const PEAK_CAP_DB = -1

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex')

function decodeMono(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
  const sr = parseInt(spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout, 10)
  return { pcm: new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4)), sr }
}

// #2·AP / Eleri listening match: constant gain so the RMS of the loudest 30% of 50 ms frames sits at -20 dBFS,
// reduced if that would put the sample peak above -1 dBFS.
function listeningMatch(inFile, outFile) {
  const { pcm, sr } = decodeMono(inFile)
  const n = Math.round(sr * 0.05)
  const frames = []
  let peak = 0
  for (let i = 0; i + n <= pcm.length; i += n) {
    let e = 0
    for (let j = i; j < i + n; j++) { e += pcm[j] * pcm[j]; if (Math.abs(pcm[j]) > peak) peak = Math.abs(pcm[j]) }
    frames.push(e / n)
  }
  frames.sort((a, b) => b - a)
  const top = frames.slice(0, Math.max(1, Math.ceil(frames.length * 0.3)))
  const speechDb = 10 * Math.log10(top.reduce((a, b) => a + b, 0) / top.length)
  const peakDb = 20 * Math.log10(peak)
  const gainDb = Math.min(TARGET_SPEECH_DB - speechDb, PEAK_CAP_DB - peakDb)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', inFile, '-af', `volume=${gainDb.toFixed(3)}dB`, '-c:a', 'pcm_f32le', outFile])
  return { speechLevelInDbfs: +speechDb.toFixed(2), appliedGainDb: +gainDb.toFixed(2), peakOutDbfs: +(peakDb + gainDb).toFixed(2), durationSeconds: +(pcm.length / sr).toFixed(3) }
}

const duration = (f) => +parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' })).toFixed(3)

async function main() {
  if (!ids.length) throw new Error('--ids required')
  fs.mkdirSync(out, { recursive: true })
  const latest = JSON.parse(execFileSync('node', [path.join(__dirname, '..', 'agent-admin', 'call.cjs'), '--agent', AGENT,
    'GET', `/api/recording/voice/${voice}/latest-takes?limit=50`], { encoding: 'utf8' }))
  const byId = new Map(latest.takes.map((t) => [t.audioId, t]))
  const manifest = { job: '9·AP', voiceId: voice, builtAt: new Date().toISOString(), host: require('os').hostname(),
    cpuCount: require('os').cpus().length, settings: ENHANCE_SETTINGS,
    chain: 'trim (detectReadBounds+atrim) -> Resemble Enhance (full) -> highpass 80 / limiter -> phone warmth EQ (#974) -> capped house loudness (#967)',
    listeningMatch: { targetSpeechDbfs: TARGET_SPEECH_DB, peakCapDbfs: PEAK_CAP_DB, method: 'constant gain, RMS of loudest 30% of 50 ms frames (#2·AP)' },
    costPerClip: 'local CPU on watson-1; £0 API spend', courseAudioWritten: false, samples: [] }

  let k = 0
  for (const id of ids) {
    const t = byId.get(id)
    if (!t || !t.url) throw new Error(`take ${id} not in ${voice}'s latest 50`)
    k++
    const masteredKey = decodeURIComponent(new URL(t.url).pathname.replace(/^\//, ''))
    // The mastered object's own metadata (x-amz-meta-*) carries the capture device, read with a 1-byte GET.
    const probe = await fetch(t.url, { headers: { Range: 'bytes=0-0' } })
    const meta = {}
    for (const [h, v] of probe.headers) if (h.startsWith('x-amz-meta-')) meta[h.slice(11)] = v
    const { rawKey } = await s3.resolveRawKey(masteredKey)
    if (!rawKey) throw new Error(`take ${id}: no raw original kept`)
    const rawTake = await s3.getRawTakeBuffer(rawKey)
    if (!rawTake) throw new Error(`take ${id}: raw ${rawKey} missing`)
    const raw = rawTake.buffer
    const ext = path.extname(rawKey).slice(1) || 'webm'
    fs.writeFileSync(path.join(out, `${k}-raw.${ext}`), raw)
    // The mastered object carries no device; --device states the session's capture (Dan 29 Nov: iPhone, per the
    // #2·AP manifest) so the phone warmth EQ (#974) is applied exactly as the booth would today.
    const recordingDevice = meta.recordingdevice || arg('device', null)
    if (k === 1) console.log('mastered metadata keys:', Object.keys(meta).join(', '))
    const deviceText = recordingDevice && recordingDevice.includes('%') ? decodeURIComponent(recordingDevice) : recordingDevice

    const plain = await ap.processRecordingBuffer(raw, { inputFormat: ext, recordingDevice: deviceText })
    fs.writeFileSync(path.join(out, `${k}-trimmed.mp3`), plain.buffer)
    let enhanceMeta = null
    const t0 = Date.now()
    const enh = await ap.processRecordingBuffer(raw, { inputFormat: ext, recordingDevice: deviceText,
      enhanceTrimmed: async (i, o) => { const m = await enhanceWav(i, o); enhanceMeta = { wallMs: m.wallMs, phraseSeconds: duration(i) }; return m } })
    const chainMs = Date.now() - t0
    if (!enh.metadata.enhance || !enh.metadata.enhance.applied) throw new Error(`take ${id}: enhance not applied: ${JSON.stringify(enh.metadata.enhance)}`)
    fs.writeFileSync(path.join(out, `${k}-enhanced.mp3`), enh.buffer)

    const lmA = listeningMatch(path.join(out, `${k}-trimmed.mp3`), path.join(out, `${k}-trimmed-lm.wav`))
    const lmB = listeningMatch(path.join(out, `${k}-enhanced.mp3`), path.join(out, `${k}-enhanced-lm.wav`))
    const s = { number: k, audioId: id, text: t.text, recordedAt: t.recordedAt, masteredKey, rawKey, rawSha256: sha(raw),
      recordingDevice: deviceText, masteringPreset: plain.metadata.filters && plain.metadata.filters.masteringPreset,
      trim: { readStartSec: plain.metadata.filters.trimReadStartSec, readEndSec: plain.metadata.filters.trimReadEndSec,
        leadMarginSec: plain.metadata.filters.trimLeadMarginSec, tailMarginSec: plain.metadata.filters.trimTailMarginSec, keptWhole: plain.metadata.keptWhole },
      phraseSeconds: enhanceMeta.phraseSeconds, enhanceWallSeconds: +(enhanceMeta.wallMs / 1000).toFixed(2),
      realTimeFactor: +(enhanceMeta.wallMs / 1000 / enhanceMeta.phraseSeconds).toFixed(2),
      wholeChainWallSeconds: +(chainMs / 1000).toFixed(2),
      loudness: { plain: plain.metadata.loudnessOutLufs, enhanced: enh.metadata.loudnessOutLufs },
      listeningMatch: { trimmed: lmA, enhanced: lmB } }
    manifest.samples.push(s)
    console.log(`${k} ${id} "${t.text}" phrase ${s.phraseSeconds}s enhance ${s.enhanceWallSeconds}s RTF ${s.realTimeFactor}`)
    fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  }

  if (wholeRawId) {
    const s = manifest.samples.find((x) => x.audioId === wholeRawId)
    if (!s) throw new Error('--whole-raw must be one of --ids')
    const rawFile = fs.readdirSync(out).find((f) => f.startsWith(`${s.number}-raw.`))
    const wav = path.join(out, `${s.number}-raw-whole.wav`)
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(out, rawFile), '-ac', '1', '-c:a', 'pcm_f32le', wav])
    const m = await enhanceWav(wav, path.join(out, `${s.number}-raw-whole-enhanced.wav`))
    manifest.wholeRawComparison = { number: s.number, audioId: wholeRawId, rawSeconds: duration(wav), enhanceWallSeconds: +(m.wallMs / 1000).toFixed(2),
      realTimeFactor: +(m.wallMs / 1000 / duration(wav)).toFixed(2), trimmedPhraseSeconds: s.phraseSeconds, trimmedEnhanceWallSeconds: s.enhanceWallSeconds }
    console.log('whole raw:', JSON.stringify(manifest.wholeRawComparison))
  }
  const ws = manifest.samples.map((x) => x.enhanceWallSeconds)
  manifest.summary = { pairs: manifest.samples.length, totalEnhanceWallSeconds: +ws.reduce((a, b) => a + b, 0).toFixed(1),
    meanEnhanceWallSeconds: +(ws.reduce((a, b) => a + b, 0) / ws.length).toFixed(2),
    meanRealTimeFactor: +(manifest.samples.reduce((a, b) => a + b.realTimeFactor, 0) / ws.length).toFixed(2) }
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  console.log('manifest:', path.join(out, 'manifest.json'))
}

// Explicit offline experiment: save the callback's actual pre-mastering WAVs, even when
// the unchanged production selector subsequently rejects the mastered candidate.
const run = process.argv.includes('--offline-preview')
  ? () => require('./post-trim-enhance-preview.cjs').main()
  : main
run().catch((e) => { console.error(e.stack || e.message); process.exit(1) })
