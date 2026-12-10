#!/usr/bin/env node
'use strict'

// Reproduce Tom's #282 samples. Audio-only: no database, TTS, transcript,
// uploads or live links. Run on Holmes with an explicit input manifest:
// node tools/audio/welsh-approved-media.cjs manifest.json output-dir [workers]
// manifest = [{courseCode, legoId, text, englishFile, englishAudioId, voiceId}]
// englishFile is relative to the manifest. Each completion is durable and
// content-addressed; changed inputs or damaged output cannot pass as resumed.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')
const { promisify } = require('node:util')
const run = promisify(require('node:child_process').execFile)
const VOICE = 'cartesia_5b7a17f4-3850-4dee-ab54-2967a9c042ef'
const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng']
const ASSETS = path.join(__dirname, 'welsh-approved-assets')
const CARRIERS = {
  'cymraeg-for.mp3': { sha256: '3013417f212bde9a349fbfcbf2837a1e70941c8982fa2253762715ee75998967', audioId: 'c9c100f4-3405-4765-a543-8a32ff38718f', cut: [0, 1.103] },
  'is.mp3': { sha256: '58c5b0a12e65cc282c7b920096acb8a007322ba1812781b1f01f1b74bbf371a5', audioId: '56df8098-ccbf-43ff-b90b-45a9c895d13f' },
}
const hash = data => crypto.createHash('sha256').update(data).digest('hex')
const fileHash = file => hash(fs.readFileSync(file))

function validate(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('manifest must contain entries')
  const seen = new Set()
  for (const row of rows) {
    if (!COURSES.includes(row.courseCode) || !/^S\d{4}L\d+$/.test(row.legoId || '')) throw new Error('invalid Welsh v2 slot')
    if (row.voiceId !== VOICE || !/^[0-9a-f-]{36}$/i.test(row.englishAudioId || '')) throw new Error('English must name its Aran PRO clone clip')
    if (typeof row.text !== 'string' || !row.text.trim() || !row.englishFile) throw new Error('English text and file required')
    const key = `${row.courseCode}/${row.legoId}`
    if (seen.has(key)) throw new Error(`duplicate slot: ${key}`)
    seen.add(key)
  }
  return rows
}

function stitchArgs(english, output) {
  return ['-v', 'error', '-y', '-i', path.join(ASSETS, 'cymraeg-for.mp3'),
    '-f', 'lavfi', '-t', '0.15', '-i', 'anullsrc=r=44100:cl=mono', '-i', english,
    '-f', 'lavfi', '-t', '0.08', '-i', 'anullsrc=r=44100:cl=mono', '-i', path.join(ASSETS, 'is.mp3'),
    '-filter_complex', '[0]aresample=44100,aformat=channel_layouts=mono[a];' +
      '[2]aresample=44100,aformat=channel_layouts=mono,silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse[c];' +
      '[4]aresample=44100,aformat=channel_layouts=mono[d];[a][1][c][3][d]concat=n=5:v=0:a=1', output]
}

function completed(dir, key) {
  try {
    const record = JSON.parse(fs.readFileSync(path.join(dir, 'complete.json')))
    return record.key === key && record.outputSha256 === fileHash(path.join(dir, 'intro.mp3')) ? record : null
  } catch { return null }
}

async function processEntry(row, { root, output, fingerprint, enhance, master }) {
  const english = path.resolve(root, row.englishFile)
  const key = hash(JSON.stringify({ row, englishSha256: fileHash(english), fingerprint, carriers: CARRIERS }))
  const dir = path.join(output, row.courseCode, row.legoId, key)
  const done = completed(dir, key)
  if (done) return { ...done, resumed: true }
  fs.mkdirSync(dir, { recursive: true })
  await run('ffmpeg', stitchArgs(english, path.join(dir, 'raw.wav')), { timeout: 60000 })
  const enhancement = await enhance(path.join(dir, 'raw.wav'), path.join(dir, 'enhanced.wav'))
  await master(path.join(dir, 'enhanced.wav'), path.join(dir, 'intro.mp3'), -16)
  const record = { key, courseCode: row.courseCode, legoId: row.legoId, text: `The Cymraeg for <src>${row.text}</src> is`,
    method: 'Tom-approved #282 / d/87f1da59', englishAudioId: row.englishAudioId, voiceId: VOICE,
    origin: 'tts', carriers: CARRIERS, enhancement, containsWelshAnswer: false,
    outputSha256: fileHash(path.join(dir, 'intro.mp3')), completedAt: new Date().toISOString() }
  fs.writeFileSync(path.join(dir, 'complete.json.tmp'), JSON.stringify(record, null, 2) + '\n')
  fs.renameSync(path.join(dir, 'complete.json.tmp'), path.join(dir, 'complete.json'))
  return record
}

async function main() {
  if (os.hostname().split('.')[0].toLowerCase() !== 'holmes') throw new Error('Run the media work on Holmes')
  const [manifest, destination, n = '2'] = process.argv.slice(2)
  const workers = Number(n)
  if (!manifest || !destination || !Number.isInteger(workers) || workers < 1) throw new Error('usage: manifest.json output-dir [workers]')
  const rows = validate(JSON.parse(fs.readFileSync(manifest)))
  for (const [file, info] of Object.entries(CARRIERS)) if (fileHash(path.join(ASSETS, file)) !== info.sha256) throw new Error(`carrier changed: ${file}`)
  const { enhanceWav, ENHANCE_SETTINGS } = require('../../services/shared/post-trim-enhance.cjs')
  const { masterToHouseLoudness } = require('../../services/audio-processor.cjs')
  const fingerprint = hash(JSON.stringify({ settings: ENHANCE_SETTINGS, code: fileHash(__filename),
    master: fileHash(require.resolve('../../services/audio-processor.cjs')),
    enhancer: fileHash(require.resolve('../../services/shared/post-trim-enhance.cjs')) }))
  let next = 0, failed = 0
  await Promise.all(Array.from({ length: Math.min(workers, rows.length) }, async () => {
    while (next < rows.length) {
      const row = rows[next++]
      try {
        const out = await processEntry(row, { root: path.dirname(path.resolve(manifest)), output: path.resolve(destination), fingerprint,
          enhance: enhanceWav, master: masterToHouseLoudness })
        console.log(JSON.stringify({ courseCode: row.courseCode, legoId: row.legoId, key: out.key, resumed: !!out.resumed, ok: true }))
      } catch (error) { failed++; console.error(JSON.stringify({ courseCode: row.courseCode, legoId: row.legoId, error: error.message })) }
    }
  }))
  if (failed) process.exitCode = 1
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1 })
module.exports = { validate, stitchArgs, completed, processEntry, VOICE, CARRIERS }
