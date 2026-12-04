#!/usr/bin/env node
'use strict'
// Protected human-phone rebuild. Historical filename and default voice retained for Dan callers.
// Preview pins the cohort, speaker, capture evidence and bytes; --apply uses ONLY that preview.
// Run only after this tool and the requested voice's allow-list change have landed.
// node tools/audio/enhance-dan-batch.cjs --out /evidence/dir [--voice human_eleri_cym_s]
//   [--limit 20] [--capture-records captures.json] [--apply]
// captures.json: take-capture-record.cjs --who eleri --from YYYY-MM-DD --to YYYY-MM-DD --json
// --device remains a Dan-only legacy session assertion; never use it to guess an unknown device.
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')
const DEFAULT_VOICE = 'human_dan_cym_s'
const VOICE_NAMES = { human_dan_cym_s: 'Dan', human_eleri_cym_s: 'Eleri' }
const AGENT = 'popty-protected-enhance-batch'
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex')

function voiceName(voiceId) {
  if (!VOICE_NAMES[voiceId]) throw new Error(`unsupported batch voice: ${voiceId}`)
  return VOICE_NAMES[voiceId]
}
function planTakes(takes, limit, voiceId = DEFAULT_VOICE) {
  voiceName(voiceId)
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error('limit must be 1..50')
  const plan = takes.slice(0, limit).map((t, i) => {
    if (t.voiceId && t.voiceId !== voiceId) throw new Error('take voice mismatch')
    const key = decodeURIComponent(new URL(t.url).pathname.slice(1))
    const match = /^mastered\/([0-9a-f-]{36})\.mp3$/i.exec(key)
    if (!match) throw new Error(`unexpected mastered key for ${t.audioId}`)
    return { number: i + 1, voiceId, audioId: t.audioId, courseCode: t.courseCode, role: t.role,
      text: t.text, recordedAt: t.recordedAt, masteredKey: key, sourceUuid: match[1] }
  })
  if (new Set(plan.map(t => t.audioId)).size !== plan.length) throw new Error('duplicate clip in cohort')
  return plan
}
function validateManifest(manifest, voiceId) {
  voiceName(voiceId)
  if (manifest.voiceId !== voiceId) throw new Error('manifest voice mismatch; use the original --voice')
  // Old Dan previews omitted cadence and per-take voice. Keep their evidence intact; require a fresh
  // preview directory rather than retroactively asserting provenance for already-processed audio.
  if (manifest.schemaVersion !== 2) throw new Error('legacy preview: create a fresh preview directory with capture evidence')
  if (!Array.isArray(manifest.plan) || !Array.isArray(manifest.samples)) throw new Error('invalid manifest')
  const ids = new Set()
  for (const t of manifest.plan) {
    if (t.voiceId !== voiceId) throw new Error('plan voice mismatch')
    if (ids.has(t.audioId)) throw new Error('duplicate clip in cohort')
    ids.add(t.audioId)
  }
  const samples = new Set()
  for (const t of manifest.samples) {
    const planned = manifest.plan.find(p => p.audioId === t.audioId)
    if (t.voiceId !== voiceId || !planned) throw new Error('sample voice/cohort mismatch')
    for (const key of Object.keys(planned)) if (t[key] !== planned[key]) throw new Error(`sample changed: ${key}`)
    if (samples.has(t.audioId)) throw new Error('duplicate sample')
    samples.add(t.audioId)
  }
  return manifest
}
function decode(value) {
  if (!value) return null
  try { return decodeURIComponent(value) } catch { return value }
}
// Prefer actual per-take provenance. An export must match voice AND both immutable object keys.
// Missing cadence is unknown, never silently natural; gapped takes cannot reach the enhancer.
function captureFor(t, meta, records = [], deviceAssumption = null) {
  if (meta.voiceid && decode(meta.voiceid) !== t.voiceId) throw new Error('master voice mismatch')
  const matches = records.filter(r => String(r.audioUuid).toLowerCase() === t.sourceUuid.toLowerCase())
  if (matches.length > 1) throw new Error('duplicate capture record')
  const record = matches[0]
  if (record && (record.voiceId !== t.voiceId || record.masteredKey !== t.masteredKey ||
    record.rawKey !== decode(meta.rawkey) || record.courseCode !== t.courseCode)) throw new Error('capture record identity mismatch')
  const headerDevice = decode(meta.recordingdevice)
  if (record?.recordingDevice && headerDevice && record.recordingDevice !== headerDevice) throw new Error('capture device conflict')
  const headerStyle = decode(meta.cadence)
  if (record?.cadence && headerStyle && record.cadence !== headerStyle) throw new Error('capture cadence conflict')
  if (deviceAssumption && t.voiceId !== DEFAULT_VOICE) throw new Error('--device is a legacy Dan-only assertion; use per-take capture records')
  return {
    recordingDevice: record?.recordingDevice || headerDevice || deviceAssumption || null,
    readStyle: record?.cadence || headerStyle || null,
    captureEvidence: record ? { source: 'recording_provenance', record } :
      { source: headerDevice ? 'master-object-metadata' : deviceAssumption ? 'legacy-Dan-session-assertion' : 'unknown' }
  }
}
function exclusionFor(capture) {
  if (capture.readStyle !== 'natural') return capture.readStyle === 'gapped' ? 'gapped-take' : 'unknown-read-style'
  if (!capture.recordingDevice) return 'unknown-device'
  return require('../../services/shared/phone-mastering.cjs').isPhoneCapture(capture.recordingDevice) ? null : 'not-phone-capture'
}
function uploadBody(t, raw, voiceId = DEFAULT_VOICE) {
  if (t.voiceId !== voiceId) throw new Error('upload voice mismatch')
  if (!t.sourceUuid || !t.audioId || !t.mimeType || exclusionFor(t)) throw new Error('incomplete or ineligible take provenance')
  return { uuid: t.audioId, audioData: raw.toString('base64'), mimeType: t.mimeType,
    metadata: { text: t.text, role: t.role, voiceId, cadence: t.readStyle },
    provenance: { reclean_of: t.sourceUuid, enhance_rebuild: true, mode: 'reclean',
      recorded_by: AGENT, recording_device: t.recordingDevice } }
}
function clipsFor(manifest, out) {
  return manifest.samples.flatMap(t => {
    const retained = !t.enhance?.applied || ['retained', 'refused'].includes(t.apply?.action)
    if (retained) return [{ label: `${t.number}. ${t.text} — original retained (${t.apply?.reason || t.exclusion || t.enhance?.reason || 'not rebuilt'})`, file: path.join(out, `${t.number}-before.mp3`) }]
    const applied = t.apply?.action === 'applied'
    return [
      { label: `${t.number}. ${t.text} — previous master`, file: path.join(out, `${t.number}-before.mp3`) },
      { label: `${t.number}. ${t.text} — ${applied ? 'rebuilt, live' : 'rebuilt preview; not applied'}`,
        file: path.join(out, `${t.number}-${applied ? 'live' : 'selected'}.mp3`) }
    ]
  })
}
function summaryFor(manifest) {
  return { planned: manifest.plan.length, considered: manifest.samples.length,
    enhanced: manifest.samples.filter(t => t.enhance?.applied).length,
    excluded: manifest.samples.filter(t => t.exclusion).length,
    retained: manifest.samples.filter(t => !t.enhance?.applied || ['retained', 'refused'].includes(t.apply?.action)).length,
    refused: manifest.samples.filter(t => t.apply?.action === 'refused').length,
    applied: manifest.samples.filter(t => t.apply?.action === 'applied').length }
}
function listeningFor(manifest, out) {
  const s = summaryFor(manifest)
  const dates = [...new Set(manifest.plan.map(t => t.recordedAt?.slice(0, 10)).filter(Boolean))].sort().join(', ')
  return { title: `${voiceName(manifest.voiceId)}: first ${s.planned} takes through the protected rebuild`,
    intro: `${s.considered}/${s.planned} pinned latest takes inspected, recorded ${dates || 'date unknown'}. ${s.applied} rebuilt revisions filed; ${s.retained} originals retained, including ${s.excluded} exclusions and ${s.refused} upload refusals. ${s.enhanced} previews passed. Each accepted revision must pass the existing 0.5 dB guard against both the previous live master and today's plain master under the existing peak cap. Unapplied previews are labelled. Actual MP3s, with no listening-only gain adjustment.`,
    clips: clipsFor(manifest, out) }
}
function checkedFile(out, name, expected) {
  if (!name || path.basename(name) !== name || !expected) throw new Error('missing evidence file/hash; preview again')
  const bytes = fs.readFileSync(path.join(out, name))
  if (!bytes.length || sha(bytes) !== expected) throw new Error(`evidence changed: ${name}`)
  return bytes
}

// I/O is injected so the complete preview/apply/resume flow is tested without any database or audio writes.
async function runBatch({ out, voiceId = DEFAULT_VOICE, limit = 20, apply = false, deviceAssumption = null, captureRecords = null }, io) {
  voiceName(voiceId)
  if (deviceAssumption && voiceId !== DEFAULT_VOICE) throw new Error('--device is a legacy Dan-only assertion')
  const file = path.join(out, 'manifest.json')
  let manifest = fs.existsSync(file) ? validateManifest(JSON.parse(fs.readFileSync(file, 'utf8')), voiceId) : null
  if (apply && !manifest) throw new Error('--apply requires a completed preview')
  if (manifest && deviceAssumption && deviceAssumption !== manifest.deviceAssumption) throw new Error('capture assertion changed')
  if (manifest && captureRecords && JSON.stringify(captureRecords) !== JSON.stringify(manifest.captureRecords)) throw new Error('capture records changed')
  if (manifest?.samples.some(t => t.apply?.action === 'pending')) throw new Error('uncertain upload: reconcile pending revision before continuing')
  if (apply && manifest?.samples.some(t => t.apply?.action === 'refused' &&
    t.apply.response?.reason === 'enhancement_not_enabled')) throw new Error('live rebuild previously stopped; resolve the recorded runtime refusal before continuing')
  // Do not bypass the locally installed allow-list, even for an offline preview.
  if (!io.allowed(voiceId)) throw new Error(`voice not enabled in this checkout: ${voiceId}; land the allow-list first`)
  if (!manifest) {
    const latest = await io.latest(voiceId)
    if (latest.voiceId !== voiceId || !Array.isArray(latest.takes)) throw new Error('unexpected latest-takes response')
    manifest = { schemaVersion: 2, voiceId, createdAt: new Date().toISOString(), settings: io.settings,
      deviceAssumption, captureRecords: captureRecords || [], plan: planTakes(latest.takes, limit, voiceId), samples: [] }
  }
  if (JSON.stringify(manifest.settings) !== JSON.stringify(io.settings)) throw new Error('enhancer settings changed since preview')
  fs.mkdirSync(out, { recursive: true })
  // An interrupted apply must not leave a publishable spec claiming the old preview is the outcome.
  const listeningFile = path.join(out, 'listening.json')
  if (fs.existsSync(listeningFile)) fs.unlinkSync(listeningFile)
  const save = () => {
    manifest.summary = summaryFor(manifest)
    fs.writeFileSync(file + '.tmp', JSON.stringify(manifest, null, 2) + '\n')
    fs.renameSync(file + '.tmp', file)
  }
  save()
  if (!apply) for (const t of manifest.plan) {
    if (manifest.samples.some(s => s.audioId === t.audioId)) continue
    const before = await io.download(t.masteredKey)
    if (!before.buffer.length) throw new Error(`${t.audioId}: empty previous master`)
    fs.writeFileSync(path.join(out, `${t.number}-before.mp3`), before.buffer)
    const capture = captureFor(t, before.meta, manifest.captureRecords, manifest.deviceAssumption)
    const sample = { ...t, ...capture, beforeSha256: sha(before.buffer) }
    sample.exclusion = exclusionFor(capture)
    if (!sample.exclusion) {
      const resolved = await io.resolveRaw(t.masteredKey)
      if (!resolved.rawKey) sample.exclusion = 'no-retained-raw'
      else {
        if (resolved.rawKey !== decode(before.meta.rawkey)) throw new Error('raw pointer changed')
        const raw = await io.getRaw(resolved.rawKey)
        if (!raw?.buffer?.length) sample.exclusion = 'missing-raw-bytes'
        else {
          const ext = path.extname(resolved.rawKey).slice(1)
          Object.assign(sample, { rawKey: resolved.rawKey, rawFile: `${t.number}-raw.${ext}`, mimeType: raw.mimeType, rawSha256: sha(raw.buffer) })
          fs.writeFileSync(path.join(out, sample.rawFile), raw.buffer)
          sample.beforeLevel = await io.measure(before.buffer)
          if (!sample.beforeLevel.measured) throw new Error(`${t.audioId}: cannot measure previous master`)
          const result = await io.process(raw.buffer, { inputFormat: ext, recordingDevice: capture.recordingDevice,
            readStyle: capture.readStyle, enhanceReferenceLufs: sample.beforeLevel.lufs })
          if (!result.buffer?.length || !result.metadata.processed || !result.metadata.enhance) throw new Error(`${t.audioId}: processing failed`)
          fs.writeFileSync(path.join(out, `${t.number}-selected.mp3`), result.buffer)
          Object.assign(sample, { selectedSha256: sha(result.buffer), enhance: result.metadata.enhance,
            loudnessOutLufs: result.metadata.loudnessOutLufs, metadata: result.metadata })
        }
      }
    }
    if (sample.exclusion) sample.enhance = { applied: false, reason: sample.exclusion }
    manifest.samples.push(sample)
    save()
  }
  if (apply) {
    if (manifest.samples.length !== manifest.plan.length) throw new Error('preview is incomplete')
    // Verify ALL before bytes before the first upload: a partial/damaged evidence pack must not apply.
    for (const t of manifest.samples) {
      checkedFile(out, `${t.number}-before.mp3`, t.beforeSha256)
      if (t.enhance.applied && !t.apply) {
        checkedFile(out, t.rawFile, t.rawSha256)
        checkedFile(out, `${t.number}-selected.mp3`, t.selectedSha256)
        const capture = captureFor(t, { voiceid: t.voiceId, rawkey: t.rawKey }, manifest.captureRecords, manifest.deviceAssumption)
        // S3-only provenance is pinned in the sample; re-check the recorded evidence rather than invent it.
        if (t.captureEvidence.source === 'recording_provenance' && (capture.recordingDevice !== t.recordingDevice || capture.readStyle !== t.readStyle)) throw new Error('sample capture changed')
        uploadBody(t, Buffer.alloc(0), voiceId)
      }
    }
    for (const t of manifest.samples) {
      if (t.apply) continue
      if (!t.enhance.applied) { t.apply = { action: 'retained', reason: t.enhance.reason }; save(); continue }
      const raw = checkedFile(out, t.rawFile, t.rawSha256)
      // A timeout may be an accepted upload with a lost response. Persist intent and STOP on resume;
      // never replay an uncertain write. The operator must reconcile it through the existing API.
      t.apply = { action: 'pending', at: new Date().toISOString() }; save()
      const response = await io.upload(t, uploadBody(t, raw, voiceId))
      const body = response.body
      if (response.status >= 500) {
        // A server failure can occur after the revision was written: it is not proof of retention.
        t.apply.reason = `HTTP ${response.status}: outcome uncertain`; t.apply.response = body; save()
        throw new Error('server error: reconcile pending revision before continuing')
      }
      if (!response.ok || !body.success) {
        t.apply = { action: 'refused', reason: body.reason || body.error || `HTTP ${response.status}`, status: response.status, response: body }; save()
        if (body.reason === 'enhancement_not_enabled') throw new Error(`live rebuild stopped: ${t.apply.reason}`)
        continue
      }
      if (body.skipped) t.apply = { action: 'retained', reason: body.reason, response: body }
      else {
        if (!body.audioProcessing?.enhance?.applied || !body.s3Key) throw new Error('server did not confirm enhancement; reconcile pending upload')
        t.apply = { action: 'applied', s3Key: body.s3Key, response: body }
      }
      save()
    }
  }
  if (manifest.samples.some(t => t.apply?.action === 'pending')) throw new Error('uncertain upload: reconcile pending revision before continuing')
  for (const t of manifest.samples) if (t.apply?.action === 'applied') {
    if (!t.liveSha256) {
      const live = await io.download(t.apply.s3Key)
      if (!live.buffer.length) throw new Error('empty live master')
      fs.writeFileSync(path.join(out, `${t.number}-live.mp3`), live.buffer)
      t.liveSha256 = sha(live.buffer); save()
    } else checkedFile(out, `${t.number}-live.mp3`, t.liveSha256)
  }
  for (const t of manifest.samples) {
    checkedFile(out, `${t.number}-before.mp3`, t.beforeSha256)
    if (t.enhance.applied && !t.apply) checkedFile(out, `${t.number}-selected.mp3`, t.selectedSha256)
  }
  save()
  fs.writeFileSync(listeningFile, JSON.stringify(listeningFor(manifest, out), null, 2) + '\n')
  return manifest
}
async function main() {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1] }
  const out = arg('out'); if (!out) throw new Error('--out required')
  const captureFile = arg('capture-records')
  const captureExport = captureFile ? JSON.parse(fs.readFileSync(captureFile, 'utf8')) : null
  if (captureExport && (captureExport.source !== 'recording_provenance' || !Array.isArray(captureExport.records))) throw new Error('expected take-capture-record --json export')
  require('dotenv').config({ path: path.join(__dirname, '../..', '.env') })
  const s3 = require('../../services/s3-production-service.cjs')
  const ap = require('../../services/audio-processor.cjs')
  const { measure } = require('../../services/audio-intelligence/tiers/loudness.cjs')
  const { enhanceWav, ENHANCE_SETTINGS, shouldEnhance } = require('../../services/shared/post-trim-enhance.cjs')
  const manifest = await runBatch({ out, voiceId: arg('voice', DEFAULT_VOICE), limit: Number(arg('limit', '20')),
    apply: process.argv.includes('--apply'), deviceAssumption: arg('device', null), captureRecords: captureExport?.records }, {
    settings: ENHANCE_SETTINGS,
    allowed: voiceId => shouldEnhance(voiceId, { POPTY_POST_TRIM_ENHANCE: 'on' }),
    latest: voiceId => JSON.parse(execFileSync(process.execPath, [path.join(__dirname, '../agent-admin/call.cjs'),
      '--agent', AGENT, 'GET', `/api/recording/voice/${voiceId}/latest-takes?limit=50`], { encoding: 'utf8' })),
    download: async key => {
      const res = await fetch(await s3.getAudioSignedUrl(null, 3600, { s3Key: key }))
      if (!res.ok) throw new Error(`audio ${key}: ${res.status}`)
      const meta = Object.fromEntries([...res.headers].filter(([h]) => h.startsWith('x-amz-meta-')).map(([h, v]) => [h.slice(11), v]))
      return { buffer: Buffer.from(await res.arrayBuffer()), meta }
    },
    resolveRaw: key => s3.resolveRawKey(key), getRaw: key => s3.getRawTakeBuffer(key), measure,
    process: (raw, options) => ap.processRecordingBuffer(raw, { ...options, enhanceTrimmed: enhanceWav }),
    upload: async (t, body) => {
      const res = await fetch(`${process.env.POPTY_URL || 'http://localhost:3470'}/api/production/${encodeURIComponent(t.courseCode)}/recording/upload`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body) })
      return { ok: res.ok, status: res.status, body: await res.json() }
    }
  })
  console.log(JSON.stringify(manifest.summary))
}
module.exports = { planTakes, uploadBody, clipsFor, captureFor, exclusionFor, validateManifest, summaryFor, listeningFor, runBatch }
if (require.main === module) main().catch(e => { console.error(e.stack || e.message); process.exit(1) })
