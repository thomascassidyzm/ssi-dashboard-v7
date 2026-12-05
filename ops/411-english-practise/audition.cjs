#!/usr/bin/env node
'use strict'
// Audition only. Calls the unchanged, committed render client and Popty HTTP
// reads; no database client, provider key, course write or replacement request.
// node ops/411-english-practise/audition.cjs render | page
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawnSync } = require('node:child_process')
const manifest = require('./manifest.json')
const dir = __dirname
const root = path.resolve(dir, '../..')
const ledgerFile = path.join(dir, 'ledger.json')
const ledger = fs.existsSync(ledgerFile) ? JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) : { renders: {}, baselines: {}, published: {} }
const popty = 'http://localhost:3470'
const surface = 'http://localhost:4317'
const headers = { 'x-agent-id': 'cs-411-practise-audition' }
const save = () => fs.writeFileSync(ledgerFile, JSON.stringify(ledger, null, 2) + '\n')
const spoken = (line, variant) => line.text.replace(/\b(practising|practise)\b/gi, word => variant[word.toLowerCase()])
const key = (line, voice, variant) => `${line.number}-${voice.name}-${variant.letter}`

async function download(url, file, hdr = headers) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return
  const r = await fetch(url, { headers: hdr, signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw Error(`Download refused: HTTP ${r.status}`)
  const bytes = Buffer.from(await r.arrayBuffer())
  if (bytes.length < 500) throw Error('Audio response too short')
  fs.writeFileSync(file, bytes)
}

function mediaInfo(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,sample_rate,channels', '-of', 'json', file], { encoding: 'utf8' })
  if (r.status !== 0) throw Error(`Invalid media: ${file}: ${r.stderr}`)
  const info = JSON.parse(r.stdout)
  if (!(Number(info.format.duration) > 0)) throw Error(`Empty media: ${file}`)
  return { ...info, sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), bytes: fs.statSync(file).size }
}

async function render() {
  fs.mkdirSync(path.join(dir, 'clips'), { recursive: true })
  // Preserve the actual linked recordings, not a by-text lookup that may pick
  // another clip. A baseline is an archived snapshot of what Popty serves now.
  for (const line of manifest.lines) {
    const file = path.join(dir, 'clips', `${line.number}-current.mp3`)
    if (!ledger.baselines[line.number]) {
      const r = await fetch(`${popty}/api/production/${manifest.course}/audio/${line.audioId}/url`, { headers, signal: AbortSignal.timeout(30000) })
      const body = await r.json()
      if (!r.ok || !body.url) throw Error(`Baseline ${line.number}: HTTP ${r.status}`)
      await download(body.url, file, {})
      ledger.baselines[line.number] = { audioId: line.audioId, capturedAt: new Date().toISOString(), objectPath: new URL(body.url).pathname, ...mediaInfo(file) }
      save()
    }
  }
  for (const line of manifest.lines) for (const voice of manifest.voices) for (const variant of manifest.variants) {
    const k = key(line, voice, variant)
    const text = spoken(line, variant)
    if (!ledger.renders[k]) {
      const args = ['tools/audio/render.cjs', '--course', manifest.course, '--role', 'known', '--text', text,
        '--voice', voice.id, '--lang', 'eng', '--trial', '--speed', '1', '--job', manifest.job,
        '--started-by', 'Tom', '--purpose', `${manifest.job} English pronunciation audition, line ${line.number}, variant ${variant.letter}, ${voice.name}`]
      const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: 180000,
        env: { ...process.env, AGENT_ID: headers['x-agent-id'], RENDER_APPROVAL_WAIT_SEC: '60' } })
      let body
      try { body = JSON.parse(r.stdout) } catch { body = { ok: false, error: (r.stderr || r.error?.message || 'No JSON response').slice(0, 1000) } }
      ledger.renders[k] = { text, at: new Date().toISOString(), exit: r.status, response: body }
      save()
      console.log(k, body.ok ? body.audioId : JSON.stringify(body))
    }
    const entry = ledger.renders[k]
    if (!entry.response.ok || !entry.response.trial || !entry.response.playPath) throw Error(`${k}: no successful trial; stop, never silently retry`)
    const file = path.join(dir, 'clips', `${k}.mp3`)
    await download(popty + entry.response.playPath, file)
    entry.media = mediaInfo(file)
    save()
  }
  console.log('Complete: 18 trial clips and 3 current recordings. No course replacements.')
}

async function surfacePost(route, body) {
  const token = process.env.CS_CONV_TOKEN
  if (!token) throw Error('CS_CONV_TOKEN required')
  const r = await fetch(surface + route, { method: 'POST', headers: { 'content-type': 'application/json', 'x-cs-conv': token }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) })
  const j = await r.json()
  if (!r.ok || j.ok === false) throw Error(`Surface ${route}: ${JSON.stringify(j)}`)
  return j
}

async function publish(file, title) {
  const name = path.basename(file)
  if (!ledger.published[name]) {
    const j = await surfacePost('/api/publish-doc', { file, title, conv_id: process.env.CS_JOB_ID, internal: true })
    const match = /\/d\/([0-9a-f]{8})/.exec(j.url || j.docUrl || '')
    if (!match) throw Error(`No publication URL: ${JSON.stringify(j)}`)
    ledger.published[name] = { ...j, audio: `/d/${match[1]}/file` }
    save()
  }
  return ledger.published[name].audio
}

async function page() {
  if (ledger.page) { console.log(JSON.stringify(ledger.page)); return }
  const items = []
  for (const line of manifest.lines) {
    if (!ledger.baselines[line.number]) throw Error('Render/download baselines first')
    items.push({ id: `${line.number}-current`, source: `${line.number}. Current Spanish-course recording — ${line.kind} ${line.ref}`,
      proposed: line.text, note: 'This is the current linked take, captured on 5 December. Rate the pronunciation of practise/practising.',
      options: ['Correct short i', 'Wrong long i', 'Unclear'], audio: await publish(path.join(dir, 'clips', `${line.number}-current.mp3`), `Practise ${line.number}: current recording`) })
    for (const voice of manifest.voices) {
      const files = manifest.variants.map(v => {
        const k = key(line, voice, v)
        if (!ledger.renders[k]?.media) throw Error(`Missing trial ${k}`)
        return path.join(dir, 'clips', `${k}.mp3`)
      })
      const file = path.join(dir, 'clips', `${line.number}-${voice.name}-ABC.mp3`)
      if (!fs.existsSync(file)) {
        // A, 1.2s silence, B, 1.2s silence, C. No spoken labels or further TTS.
        const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap(f => ['-i', f]), '-f', 'lavfi', '-t', '1.2', '-i', 'anullsrc=r=44100:cl=mono',
          '-filter_complex', '[0:a]aresample=44100,aformat=channel_layouts=mono[a];[1:a]aresample=44100,aformat=channel_layouts=mono[b];[2:a]aresample=44100,aformat=channel_layouts=mono[c];[3:a]asplit=2[g1][g2];[a][g1][b][g2][c]concat=n=5:v=0:a=1[out]',
          '-map', '[out]', '-c:a', 'libmp3lame', '-b:a', '128k', file], { encoding: 'utf8' })
        if (r.status !== 0) throw Error(r.stderr)
      }
      const media = mediaInfo(file)
      ledger.bundles = ledger.bundles || {}
      ledger.bundles[path.basename(file)] = media
      save()
      const lengths = manifest.variants.map(v => Number(ledger.renders[key(line, voice, v)].media.format.duration))
      items.push({ id: `${line.number}-${voice.name}`, source: `${line.number}. ${voice.name} — three possible fixes`, proposed: line.text,
        note: `Play order: A, pause, B, pause, C. A starts at 0s; B at ${(lengths[0] + 1.2).toFixed(1)}s; C at ${(lengths[0] + lengths[1] + 2.4).toFixed(1)}s. Choose the most natural short-i pronunciation. These are audition clips; learners still hear the current take.`,
        options: ['A is best', 'B is best', 'C is best', 'All three sound right', 'None sounds right'],
        audio: await publish(file, `Practise ${line.number}: ${voice.name}, A then B then C`) })
    }
  }
  fs.writeFileSync(path.join(dir, 'review-items.json'), JSON.stringify(items, null, 2) + '\n')
  ledger.page = await surfacePost('/api/review-page', { title: 'Practise / practising — three lines, three possible fixes', conv_id: process.env.CS_JOB_ID, items })
  save()
  console.log(JSON.stringify(ledger.page))
}

const action = { render, page }[process.argv[2]]
if (!action) throw Error('Usage: audition.cjs render | page')
action().catch(e => { console.error(e.message); process.exitCode = 1 })
