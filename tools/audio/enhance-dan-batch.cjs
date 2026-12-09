#!/usr/bin/env node
'use strict'
// Rebuild the first N latest Dan phone takes, via Popty's existing revision-aware upload API.
// Preview is the default. --apply requires the saved preview, so a resume cannot change the cohort.
// node tools/audio/enhance-dan-batch.cjs --out /evidence/dir [--limit 20] [--device 'iPhone Microphone'] [--apply]
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')
const VOICE = 'human_dan_cym_s'
const AGENT = 'popty-14ap-enhance'

function planTakes(takes, limit) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error('limit must be 1..50')
  return takes.slice(0, limit).map((t, i) => {
    const key = decodeURIComponent(new URL(t.url).pathname.slice(1))
    const match = /^mastered\/([0-9a-f-]{36})\.mp3$/i.exec(key)
    if (!match) throw new Error(`unexpected mastered key for ${t.audioId}`)
    return { number: i + 1, audioId: t.audioId, courseCode: t.courseCode, role: t.role,
      text: t.text, recordedAt: t.recordedAt, masteredKey: key, sourceUuid: match[1] }
  })
}
function uploadBody(t, raw) {
  if (!t.sourceUuid || !t.audioId || !t.recordingDevice) throw new Error('incomplete take provenance')
  return { uuid: t.audioId, audioData: raw.toString('base64'), mimeType: t.mimeType,
    metadata: { text: t.text, role: t.role, voiceId: VOICE },
    provenance: { reclean_of: t.sourceUuid, enhance_rebuild: true, mode: 'reclean',
      recorded_by: AGENT, recording_device: t.recordingDevice } }
}
function clipsFor(manifest, out) {
  return manifest.samples.flatMap(t => {
    const retained = !t.enhance.applied || t.apply?.action === 'retained'
    if (retained) return [{ label: `${t.number}. ${t.text} — original retained (${t.metadata?.filters?.trimFoundRead === false ? 'no isolated read' : 'volume protection'})`, file: path.join(out, `${t.number}-before.mp3`) }]
    const applied = t.apply?.action === 'applied'
    return [
      { label: `${t.number}. ${t.text} — previous master`, file: path.join(out, `${t.number}-before.mp3`) },
      { label: `${t.number}. ${t.text} — ${applied ? 'rebuilt, live' : 'rebuilt preview'}`,
        file: path.join(out, `${t.number}-${applied ? 'live' : 'selected'}.mp3`) }
    ]
  })
}
async function main() {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
  const out = arg('out'); if (!out) throw new Error('--out required')
  const apply = process.argv.includes('--apply')
  const file = path.join(out, 'manifest.json')
  if (apply && !fs.existsSync(file)) throw new Error('--apply requires a completed preview')
  require('dotenv').config({ path: path.join(__dirname, '../..', '.env') })
  const s3 = require('../../services/s3-production-service.cjs')
  const ap = require('../../services/audio-processor.cjs')
  const { measure } = require('../../services/audio-intelligence/tiers/loudness.cjs')
  const { enhanceWav, ENHANCE_SETTINGS, enhancerForTake } = require('../../services/shared/post-trim-enhance.cjs')
  const call = (method, route) => JSON.parse(execFileSync(process.execPath,
    [path.join(__dirname, '../agent-admin/call.cjs'), '--agent', AGENT, method, route], { encoding: 'utf8' }))
  const download = async key => {
    const res = await fetch(await s3.getAudioSignedUrl(null, 3600, { s3Key: key }))
    if (!res.ok) throw new Error(`S3 ${key}: ${res.status}`)
    return Buffer.from(await res.arrayBuffer())
  }
  fs.mkdirSync(out, { recursive: true })
  let manifest = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
  if (!manifest) {
    const latest = call('GET', `/api/recording/voice/${VOICE}/latest-takes?limit=50`)
    if (latest.voiceId !== VOICE || !Array.isArray(latest.takes)) throw new Error('unexpected latest-takes response')
    manifest = { job: '14·AP', voiceId: VOICE, createdAt: new Date().toISOString(), settings: ENHANCE_SETTINGS,
      deviceAssumption: arg('device', null), plan: planTakes(latest.takes, Number(arg('limit', '20'))), samples: [] }
  }
  const save = () => { fs.writeFileSync(file + '.tmp', JSON.stringify(manifest, null, 2) + '\n'); fs.renameSync(file + '.tmp', file) }
  save()
  if (!apply) for (const t of manifest.plan) {
    if (manifest.samples.some(s => s.audioId === t.audioId)) continue
    const before = await download(t.masteredKey)
    const resolved = await s3.resolveRawKey(t.masteredKey)
    if (!resolved.rawKey) throw new Error(`${t.audioId}: no retained raw`)
    const raw = await s3.getRawTakeBuffer(resolved.rawKey)
    if (!raw) throw new Error(`${t.audioId}: missing raw bytes`)
    // Older S3 masters omit the device. A caller must state the known session capture; no guessing.
    const response = await fetch(await s3.getAudioSignedUrl(null, 3600, { s3Key: t.masteredKey }), { headers: { Range: 'bytes=0-0' } })
    if (!response.ok) throw new Error(`capture metadata read: ${response.status}`)
    const device = response.headers.get('x-amz-meta-recordingdevice') || manifest.deviceAssumption
    const recordingDevice = device && decodeURIComponent(device)
    if (!enhancerForTake({ voiceId: VOICE, recordingDevice }, { POPTY_POST_TRIM_ENHANCE: 'on' })) throw new Error(`${t.audioId}: not an eligible phone capture`)
    const rawFile = `${t.number}-raw.${path.extname(resolved.rawKey).slice(1)}`
    fs.writeFileSync(path.join(out, rawFile), raw.buffer)
    fs.writeFileSync(path.join(out, `${t.number}-before.mp3`), before)
    const beforeLevel = await measure(before)
    if (!beforeLevel.measured) throw new Error(`${t.audioId}: cannot measure previous master`)
    const options = { inputFormat: path.extname(resolved.rawKey).slice(1), recordingDevice, enhanceReferenceLufs: beforeLevel.lufs }
    const result = await ap.processRecordingBuffer(raw.buffer, { ...options, enhanceTrimmed: enhanceWav })
    if (!result.metadata.processed) throw new Error(`${t.audioId}: processing failed`)
    fs.writeFileSync(path.join(out, `${t.number}-selected.mp3`), result.buffer)
    manifest.samples.push({ ...t, rawKey: resolved.rawKey, rawFile, mimeType: raw.mimeType, recordingDevice,
      rawSha256: crypto.createHash('sha256').update(raw.buffer).digest('hex'), enhance: result.metadata.enhance,
      beforeLevel, loudnessOutLufs: result.metadata.loudnessOutLufs, metadata: result.metadata })
    save()
    console.log(`${t.number}/${manifest.plan.length} ${result.metadata.enhance.reason}: ${t.text}`)
  }
  if (apply) {
    if (manifest.samples.length !== manifest.plan.length) throw new Error('preview is incomplete')
    for (const t of manifest.samples) {
      if (t.apply) continue
      if (!t.enhance.applied) { t.apply = { action: 'retained', reason: t.enhance.reason }; save(); continue }
      const raw = fs.readFileSync(path.join(out, t.rawFile))
      if (crypto.createHash('sha256').update(raw).digest('hex') !== t.rawSha256) throw new Error(`raw changed: ${t.audioId}`)
      const response = await fetch(`${process.env.POPTY_URL || 'http://localhost:3470'}/api/production/${encodeURIComponent(t.courseCode)}/recording/upload`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(uploadBody(t, raw)) })
      const body = await response.json()
      if (!response.ok || !body.success) throw new Error(`${t.audioId}: upload ${response.status} ${JSON.stringify(body)}`)
      if (body.skipped) t.apply = { action: 'retained', reason: body.reason, response: body }
      else {
        if (!body.audioProcessing?.enhance?.applied) throw new Error('server did not confirm enhancement')
        // Persist the successful revision before downloading: a network interruption must never upload twice.
        t.apply = { action: 'applied', s3Key: body.s3Key, response: body }; save()
      }
      save()
      console.log(`${t.number}/${manifest.plan.length} ${t.apply.action}: ${t.text}`)
    }
  }
  for (const t of manifest.samples) if (t.apply?.action === 'applied' && !fs.existsSync(path.join(out, `${t.number}-live.mp3`))) {
    fs.writeFileSync(path.join(out, `${t.number}-live.mp3`), await download(t.apply.s3Key))
  }
  manifest.summary = { considered: manifest.samples.length, enhanced: manifest.samples.filter(t => t.enhance.applied).length,
    retained: manifest.samples.filter(t => !t.enhance.applied || t.apply?.action === 'retained').length,
    applied: manifest.samples.filter(t => t.apply?.action === 'applied').length }
  save()
  fs.writeFileSync(path.join(out, 'listening.json'), JSON.stringify({ title: `Dan: first ${manifest.samples.length} phone takes through the protected rebuild`,
    intro: `${manifest.summary.considered} takes from 29 November. ${manifest.summary.applied} rebuilt revisions filed; ${manifest.summary.retained} originals retained where reconstruction failed the volume check or no read could be isolated. A rebuilt revision must match both the previous live master and today’s plain master within 0.5 dB under the existing peak cap. Rebuilt takes have a before/after pair; retained takes have one player. These are the actual MP3s, with no listening-only gain adjustment.`,
    clips: clipsFor(manifest, out) }, null, 2) + '\n')
  console.log(JSON.stringify(manifest.summary))
}
module.exports = { planTakes, uploadBody, clipsFor }
if (require.main === module) main().catch(e => { console.error(e.stack || e.message); process.exit(1) })
