#!/usr/bin/env node
'use strict'
// Assemble and verify local preview evidence; no API/database calls or publication.
// node tools/audio/post-trim-enhance-preview-page.cjs <evidence-root> <report-dir>
const fs = require('fs')
const path = require('path')
const os = require('os')
const crypto = require('crypto')
const { measureTruePeak } = require('../../services/audio-processor.cjs')
const { ENHANCE_SETTINGS } = require('../../services/shared/post-trim-enhance.cjs')
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const write = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n')

async function main() {
  const [root, report] = process.argv.slice(2)
  if (!path.isAbsolute(root || '') || !report) throw new Error('need absolute evidence root and report directory')
  fs.mkdirSync(report, { recursive: true })
  const manifests = ['aran', 'catrin'].map(v => JSON.parse(fs.readFileSync(path.join(root, v, 'manifest.json'))))
  if (manifests.some(m => !m.completedAt || m.samples.length !== 10)) throw new Error('need ten completed pairs per speaker')
  const runtime = path.join(os.homedir(), '.local/share/popty/resemble-enhance/0.0.1-cpu-v1')
  const checkpointSha256 = sha(path.join(runtime, 'model/ds/G/default/mp_rank_00_model_states.pt'))
  if (checkpointSha256 !== ENHANCE_SETTINGS.checkpointSha256) throw new Error('unexpected model checkpoint')
  if (sha(path.join(runtime, 'run.py')) !== sha(path.join(__dirname, 'resemble/run.py'))) throw new Error('runtime wrapper differs')
  const evidence = { job: '23·AP', createdAt: new Date().toISOString(), evidenceRoot: root,
    runtime: { checkpointSha256, wrapperSha256: sha(path.join(runtime, 'run.py')) },
    sourceFiles: Object.fromEntries(['tools/audio/post-trim-enhance-probe.cjs', 'tools/audio/post-trim-enhance-preview.cjs',
      'services/audio-processor.cjs', 'services/shared/post-trim-enhance.cjs', 'services/s3-production-service.cjs',
      'tools/agent-admin/call.cjs', 'tools/audio/take-capture-record.cjs'].map(f => [f, sha(f)])),
    captureLookup: { tool: 'tools/audio/take-capture-record.cjs (committed, unchanged)',
      arguments: '--who aran / catrin --from 2026-12-04 --to 2026-12-05 --rows',
      result: '0 rows each. Guard routed reads to nightly QA copy ssi_copy_20261204t033000z, before these recordings.',
      conclusion: 'Device unavailable through the permitted sources for this run; no session/device inference.' },
    selectorContext: 'productionSelection records the unchanged selector during a local master calculation with available metadata and no existing-master reference; it is not a live eligibility decision. Its returned audio is never used for these players.',
    playbackVerified: false, auditoryJudgement: 'Not made; this is Tom’s listening gate.', voices: manifests }
  const clips = []
  for (const m of manifests) for (const s of m.samples) {
    const dir = path.join(root, m.name.toLowerCase())
    const check = (file, expected) => { if (sha(path.join(dir, file)) !== expected) throw new Error(`hash mismatch: ${file}`) }
    check(s.files.raw, s.rawSha256); check(s.files.trimmed, s.trimmedSha256); check(s.files.enhanced, s.enhancedSha256)
    if (s.trimmedSha256 === s.enhancedSha256) throw new Error('identical A/B')
    s.takeUuid = path.basename(s.rawKey, path.extname(s.rawKey))
    s.trimBounds = { detectedStartSec: s.trim.trimReadStartSec, detectedEndSec: s.trim.trimReadEndSec,
      renderedStartSec: Number(Math.max(0, s.trim.trimReadStartSec - s.trim.trimMarginSec).toFixed(3)),
      renderedDurationSeconds: s.listeningMatch.before[0].durationSeconds,
      leadMarginSec: s.trim.trimLeadMarginSec, tailMarginSec: s.trim.trimTailMarginSec }
    s.trimBounds.renderedEndSec = s.trimBounds.renderedStartSec + s.trimBounds.renderedDurationSeconds
    const shortRoom = s.trim.trimLeadMarginSec < 0.35 || s.trim.trimTailMarginSec < 0.35
      ? ` · Original room: ${Math.round(s.trim.trimLeadMarginSec * 1000)} ms before / ${Math.round(s.trim.trimTailMarginSec * 1000)} ms after detected speech` : ''
    for (const [i, p] of s.files.players.entries()) {
      check(p.file, p.sha256)
      p.truePeakDbtp = await measureTruePeak(path.join(dir, p.file))
      if (!Number.isFinite(p.truePeakDbtp) || p.truePeakDbtp > -1) throw new Error(`unsafe preview true peak: ${p.file}`)
      const variant = i === 0 ? 'Trimmed original' : 'Same trim + Resemble Enhance (full)'
      clips.push({ label: `${m.name} ${String(s.number).padStart(2, '0')}${i === 0 ? 'A' : 'B'} · ${variant} · ${s.text} · Capture: ${s.recordingDevice || 'unknown (metadata unavailable)'}${shortRoom} · Take ${s.takeUuid}`, file: path.join(dir, p.file) })
    }
  }
  const all = manifests.flatMap(m => m.samples)
  evidence.summary = { pairs: all.length, players: clips.length,
    missingDeviceMetadata: all.filter(s => !s.recordingDevice).length,
    maxPairDifferenceDb: Math.max(...all.map(s => s.listeningMatch.differenceDb)),
    highestTruePeakDbtp: Math.max(...all.flatMap(s => s.files.players.map(p => p.truePeakDbtp))),
    productionFallbacks: all.filter(s => !s.productionSelection.applied).length,
    enhancedSeconds: all.reduce((n, s) => n + s.listeningMatch.before[0].durationSeconds, 0),
    enhanceWallSeconds: all.reduce((n, s) => n + s.enhancement.wallMs / 1000, 0) }
  const displayedDifference = (Math.ceil(evidence.summary.maxPairDifferenceDb * 1000) / 1000).toFixed(3)
  const spec = { title: 'Aran + Catrin: trimmed original versus Resemble Enhance — 10 takes each',
    intro: `20 pairs from today’s latest retained takes: 10 Aran short phrases, then 10 Catrin dialogue clips. In each pair, A is the trimmed original and B is the same trimmed phrase processed with Resemble Enhance (full). Both have only constant gain for listening, followed by MP3 encoding. No downstream mastering or device EQ is included.\n\n` +
      `The final MP3 pairs match within ${displayedDifference} dB using the RMS of the loudest 30% of 50 ms frames. This is a speech-level match, not a claim of identical perceived loudness. Every B is the actual enhanced candidate, even if the unchanged selector rejects its master during this offline run.\n\n` +
      `Capture provenance gap: ${evidence.summary.missingDeviceMetadata}/20 takes have no device metadata on the S3 object. The permitted capture-record tool reads the overnight QA copy, before today’s takes. Their devices are unknown; neither speaker is assumed to be using a phone. The dates returned by latest-takes are filing timestamps, not independently verified capture times.\n\n` +
      `Listening experiment only. No course audio, recording revisions, casting or SSi database writes; no live enhancement opt-in for Aran or Catrin. Resemble Enhance 0.0.1, full enhancement, lambda 1, tau 0.5, midpoint, 64 evaluations, seed 0.\n\nListen for room noise, clarity, consonants and whether the voice still sounds natural.`, clips }
  write(path.join(report, 'manifest.json'), evidence)
  write(path.join(report, 'spec.json'), spec)
  console.log(JSON.stringify(evidence.summary, null, 2))
}
main().catch(e => { console.error(e.stack || e.message); process.exitCode = 1 })
