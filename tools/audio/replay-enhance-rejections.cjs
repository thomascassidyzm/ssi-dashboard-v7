#!/usr/bin/env node
'use strict'
// Offline replay of #14·AP's rejected previews. Reads saved evidence only: no API,
// credentials, database or S3. Never applies a revision. Uses the real current chain.
// node tools/audio/replay-enhance-rejections.cjs --from <batch-dir> --out <new-dir> [--numbers 9,20]
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const ap = require('../../services/audio-processor.cjs')
const { enhanceWav } = require('../../services/shared/post-trim-enhance.cjs')
const { measure } = require('../../services/audio-intelligence/tiers/loudness.cjs')
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex')
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1] }

async function main() {
  const from = arg('from'), out = arg('out')
  if (!from || !out) throw new Error('--from and --out required')
  const previous = JSON.parse(fs.readFileSync(path.join(from, 'manifest.json'), 'utf8'))
  const numbers = arg('numbers')?.split(',').map(Number)
  const cohort = previous.samples.filter(t =>
    (t.apply?.reason || t.enhance?.reason) === 'quieter-at-safe-peak-cap' &&
    (!numbers || numbers.includes(t.number)))
  if (!cohort.length) throw new Error('No volume rejections in the saved manifest')
  // Refuse to overwrite an earlier run: each report describes exactly one source revision.
  fs.mkdirSync(out, { recursive: false })
  const report = { job: '22·AP', createdAt: new Date().toISOString(), from,
    sourceCommit: require('child_process').execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    liveWrites: false, considered: cohort.length, samples: [] }
  const save = () => fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(report, null, 2) + '\n')
  save()
  for (const t of cohort) {
    const raw = fs.readFileSync(path.join(from, t.rawFile))
    if (sha(raw) !== t.rawSha256) throw new Error(`Saved raw hash changed: ${t.audioId}`)
    const before = fs.readFileSync(path.join(from, `${t.number}-before.mp3`))
    const beforeLevel = await measure(before)
    if (!beforeLevel.measured) throw new Error(`Cannot measure previous master: ${t.audioId}`)
    const start = Date.now()
    const result = await ap.processRecordingBuffer(raw, {
      inputFormat: path.extname(t.rawFile).slice(1), recordingDevice: t.recordingDevice,
      enhanceReferenceLufs: beforeLevel.lufs,
      enhanceTrimmed: async (input, output) => {
        fs.copyFileSync(input, path.join(out, `${t.number}-trimmed.wav`))
        const meta = await enhanceWav(input, output)
        fs.copyFileSync(output, path.join(out, `${t.number}-enhanced-unmatched.wav`))
        return meta
      }
    })
    if (!result.metadata.processed) throw new Error(`Processing failed: ${t.audioId}`)
    fs.writeFileSync(path.join(out, `${t.number}-selected.mp3`), result.buffer)
    report.samples.push({ number: t.number, audioId: t.audioId, text: t.text,
      rawSha256: sha(raw), rawHashMatches: true, beforeSha256: sha(before), beforeLevel,
      oldCandidateLufs: t.enhance.candidateLufs, metadata: result.metadata,
      selectedSha256: sha(result.buffer), wallMs: Date.now() - start })
    save()
    console.log(`${report.samples.length}/${cohort.length} #${t.number} ${result.metadata.enhance?.reason}: ` +
      `${result.metadata.enhance?.candidateLufs} LUFS vs ${beforeLevel.lufs} previous`)
  }
  report.summary = { replayed: report.samples.length,
    sourceMatched: report.samples.filter(t => t.metadata.enhance?.sourceMatch).length,
    accepted: report.samples.filter(t => t.metadata.enhance?.applied).length,
    rejected: report.samples.filter(t => !t.metadata.enhance?.applied).length }
  save()
  console.log(JSON.stringify(report.summary))
}
if (require.main === module) main().catch(e => { console.error(e.stack || e.message); process.exitCode = 1 })
