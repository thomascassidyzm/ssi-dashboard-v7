'use strict'

// Listening only, invoked by post-trim-enhance-probe.cjs --offline-preview.
// GET latest-takes through the committed signed API caller; S3 reads through the
// committed helper. No database client, upload, revision or production configuration.
// Usage: --voice ID --name Aran --count 10 --out /absolute/evidence/directory
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')
const ap = require('../../services/audio-processor.cjs')
const s3 = require('../../services/s3-production-service.cjs')
const { enhanceWav, ENHANCE_SETTINGS } = require('../../services/shared/post-trim-enhance.cjs')
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
const sha = b => crypto.createHash('sha256').update(b).digest('hex')
const fileSha = f => sha(fs.readFileSync(f))
const run = (bin, args) => execFileSync(bin, args, { maxBuffer: 1 << 28 })
const write = (f, value) => fs.writeFileSync(f, JSON.stringify(value, null, 2) + '\n')

// Same listening metric as the existing probe, now including the partial final
// frame in peak detection. Final MP3s are measured, not just predicted from gain.
function measure(file) {
  const info = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]))
  const sr = Number(info.streams[0].sample_rate)
  const bytes = run('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-f', 'f32le', '-'])
  const pcm = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
  const frames = [], n = Math.round(sr * 0.05)
  let peak = 0, energy = 0
  for (let i = 0; i < pcm.length; i++) {
    if (!Number.isFinite(pcm[i])) throw new Error('non-finite PCM')
    peak = Math.max(peak, Math.abs(pcm[i])); energy += pcm[i] ** 2
  }
  for (let i = 0; i + n <= pcm.length; i += n) {
    let e = 0
    for (let j = i; j < i + n; j++) e += pcm[j] ** 2
    frames.push(e / n)
  }
  frames.sort((a, b) => b - a)
  const top = frames.slice(0, Math.max(1, Math.ceil(frames.length * 0.3)))
  const speechDbfs = 10 * Math.log10(top.reduce((a, b) => a + b, 0) / top.length)
  if (!Number.isFinite(speechDbfs)) throw new Error('no measurable speech')
  return { speechDbfs, peakDbfs: 20 * Math.log10(peak), rmsDbfs: 10 * Math.log10(energy / pcm.length),
    durationSeconds: pcm.length / sr, sampleRate: sr, codec: info.streams[0].codec_name, container: info.format.format_name }
}

function matchPair(inputs, outputs) {
  const before = inputs.map(measure)
  // Both sides use one feasible target. Lower BOTH if either needs headroom;
  // there is no limiter, compression, EQ or independently capped mismatch.
  let target = Math.min(-20, ...before.map(m => m.speechDbfs - m.peakDbfs - 2))
  const gain = before.map(m => target - m.speechDbfs)
  for (let attempt = 0; attempt < 4; attempt++) {
    inputs.forEach((f, i) => run('ffmpeg', ['-v', 'error', '-y', '-i', f, '-af', `volume=${gain[i]}dB`,
      '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', outputs[i]]))
    const after = outputs.map(measure)
    const delta = Math.abs(after[0].speechDbfs - after[1].speechDbfs)
    const maxPeak = Math.max(...after.map(m => m.peakDbfs))
    if (delta <= 0.05 && maxPeak <= -1) return { method: 'RMS of loudest 30% of complete 50 ms frames; constant gain only; measured final MP3',
      commonTargetDbfs: target, differenceDb: delta, before, appliedGainDb: gain, after }
    if (maxPeak > -1) target -= maxPeak + 1.2
    gain.forEach((g, i) => { gain[i] = g + target - after[i].speechDbfs })
  }
  throw new Error('final MP3 pair did not meet level/peak checks')
}

async function main() {
  const voice = arg('voice'), name = arg('name'), out = arg('out')
  const count = Number(arg('count', '10'))
  if (!voice || !name || !path.isAbsolute(out || '') || !Number.isInteger(count) || count < 1 || count > 10)
    throw new Error('--voice, --name, absolute --out and --count 1..10 required')
  if (arg('device')) throw new Error('Device overrides forbidden: use take metadata only')
  fs.mkdirSync(out, { recursive: true })
  const manifestPath = path.join(out, 'manifest.json')
  let manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath)) : null
  if (!manifest) {
    const apiPath = `/api/recording/voice/${voice}/latest-takes?limit=${count}`
    const latest = JSON.parse(run('node', [path.join(__dirname, '../agent-admin/call.cjs'),
      '--agent', 'popty-23ap-preview', 'GET', apiPath]))
    if (latest.voiceId !== voice || latest.takes.length !== count) throw new Error('unexpected latest-takes result')
    manifest = { job: '23·AP', name, voiceId: voice, createdAt: new Date().toISOString(),
      baseCommit: run('git', ['rev-parse', 'HEAD']).toString().trim(), apiPath,
      selection: `${count} latest takes, no selection by enhancement outcome`, settings: ENHANCE_SETTINGS,
      chain: 'production trim callback WAV -> original A / Resemble Enhance full B -> constant gain -> MP3',
      noWriteProvenance: { ssiDatabaseWrites: false, courseAudioWrites: false, revisionWrites: false,
        castingWrites: false, optInChanges: false, s3Writes: false,
        reads: ['Popty latest-takes GET', 'committed S3 resolveRawKey/getRawTakeBuffer/getAudioSignedUrl', 'signed S3 metadata GET'],
        writes: ['local evidence files only; separate clip-page publication to Command Surface'] },
      plan: latest.takes.map(({ url, ...t }) => ({ ...t, masteredKey: decodeURIComponent(new URL(url).pathname.slice(1)) })),
      samples: [], gaps: [] }
    write(manifestPath, manifest)
  }
  if (manifest.voiceId !== voice || manifest.plan.length !== count) throw new Error('resume parameters differ')
  for (const [index, t] of manifest.plan.entries()) {
    if (manifest.samples.some(s => s.audioId === t.audioId)) continue
    const number = index + 1, prefix = String(number).padStart(2, '0')
    const { rawKey } = await s3.resolveRawKey(t.masteredKey)
    if (!rawKey) throw new Error(`${t.audioId}: retained raw missing`)
    const raw = await s3.getRawTakeBuffer(rawKey)
    if (!raw) throw new Error(`${t.audioId}: retained raw bytes unavailable`)
    const metaResponse = await fetch(await s3.getAudioSignedUrl(null, 3600, { s3Key: t.masteredKey }), { headers: { Range: 'bytes=0-0' } })
    if (!metaResponse.ok) throw new Error(`metadata GET ${metaResponse.status}`)
    const meta = Object.fromEntries([...metaResponse.headers].filter(([h]) => h.startsWith('x-amz-meta-')).map(([h, v]) => [h.slice(11), v]))
    await metaResponse.arrayBuffer()
    const device = meta.recordingdevice || meta.recording_device
    const recordingDevice = device ? decodeURIComponent(device) : null
    const readStyle = meta.cadence === 'gapped' ? 'gapped' : 'natural'
    const inputFormat = path.extname(rawKey).slice(1)
    const rawFile = path.join(out, `${prefix}-raw.${inputFormat}`)
    const a = path.join(out, `${prefix}-trimmed.wav`), b = path.join(out, `${prefix}-enhanced.wav`)
    fs.writeFileSync(rawFile, raw.buffer)
    let enhancement = null, calls = 0
    const processed = await ap.processRecordingBuffer(raw.buffer, { inputFormat, recordingDevice, readStyle,
      enhanceTrimmed: async (input, output) => {
        if (++calls !== 1) throw new Error('unexpected repeated enhancer callback')
        fs.copyFileSync(input, a)
        enhancement = await enhanceWav(input, output)
        fs.copyFileSync(output, b)
        return enhancement
      } })
    // Never use processed.buffer here: it may be the retained plain master.
    if (!enhancement || calls !== 1 || !fs.existsSync(b)) throw new Error(`${t.audioId}: no enhanced preview produced`)
    if (fileSha(a) === fileSha(b)) throw new Error('enhanced candidate identical to input')
    const outputs = ['A-trimmed', 'B-enhanced'].map(s => path.join(out, `${prefix}-${s}.mp3`))
    const listeningMatch = matchPair([a, b], outputs)
    const sample = { number, ...t, rawKey, rawSha256: sha(raw.buffer), rawBytes: raw.buffer.length,
      recordingDevice, deviceSource: recordingDevice ? 'mastered object metadata' : null,
      deviceGap: recordingDevice ? null : 'No device metadata on mastered object; today’s capture record is absent from the nightly QA copy. Capture is unknown, not assumed phone.',
      readStyle, sourceMetadata: meta, trim: processed.metadata.filters, productionSelection: processed.metadata.enhance,
      enhancement, files: { raw: path.basename(rawFile), trimmed: path.basename(a), enhanced: path.basename(b),
        players: outputs.map(f => ({ file: path.basename(f), sha256: fileSha(f) })) },
      trimmedSha256: fileSha(a), enhancedSha256: fileSha(b), listeningMatch }
    manifest.samples.push(sample)
    if (sample.deviceGap) manifest.gaps.push({ audioId: t.audioId, gap: sample.deviceGap })
    write(manifestPath, manifest)
    console.log(`${name} ${number}/${count}: ${t.audioId}; ${listeningMatch.before[0].durationSeconds.toFixed(2)}s; enhance ${(enhancement.wallMs / 1000).toFixed(1)}s; pair delta ${listeningMatch.differenceDb.toFixed(3)} dB; device ${recordingDevice || 'UNKNOWN'}`)
  }
  manifest.completedAt = new Date().toISOString()
  write(manifestPath, manifest)
}

module.exports = { main, measure, matchPair }
