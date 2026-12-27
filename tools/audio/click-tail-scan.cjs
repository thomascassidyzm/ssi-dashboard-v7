#!/usr/bin/env node
'use strict'
// Run the click-tail detector over every clip in a list, as the learner is served it (cs #673). Touches no database.
//   node tools/audio/click-tail-scan.cjs --in inventory.jsonl --out scan.jsonl
// One line per audio id: verdict (click | held | clean), endDb (loudest of the last 10 ms: high means cut off mid-sound).
// Resumes: ids already in --out are skipped.
// --from-store reads each row's s3_key straight from the audio store: for estate-wide counts, no load on the learner proxy or live DB.
const fs = require('fs')
const { execFile } = require('child_process')
const L = require('./click-tail-lib.cjs')

const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : [])
const decode = (bytes) => new Promise((ok, bad) => {
  const p = execFile('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', String(L.SR), 'pipe:1'],
    { encoding: 'buffer', maxBuffer: 1 << 28 }, (e, b) => (e ? bad(e) : ok(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)))))
  p.stdin.on('error', () => {})
  p.stdin.end(bytes)
})

function measure (x, text, lang) {
  const { verdict, burst } = L.classify(x, text, lang)
  const r = L.frames(x).rms
  // cliffDb: how loud the last audible 15 ms are. Speech that decays ends quietly; a cut-off stops while still loud.
  let k = r.length - 1
  while (k > 2 && r[k] < -60) k--
  return { verdict, cliffDb: Math.round(Math.max(r[k], r[k - 1], r[k - 2])), endDb: Math.round(Math.max(...r.slice(-2))), peakDb: burst ? Math.round(burst.peakDb) : null }
}

function fromProxy () {
  const { fetchServed } = require('../../services/shared/ingest-cut.cjs').liveDeps({})
  return (r) => fetchServed({ id: r.audio_id, audio_revision: r.audio_revision })
}
function fromStore () {
  const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3')
  const store = require('../../services/shared/audio-store.cjs')
  const client = store.wrapAudioClient(new S3Client({ region: process.env.AWS_REGION || 'eu-west-1' }))
  return async (r) => {
    const out = await client.send(new GetObjectCommand({ Bucket: store.S3_AUDIO_BUCKET, Key: r.s3_key }))
    return Buffer.from(await out.Body.transformToByteArray())
  }
}

async function main (argv) {
  const opt = (f) => argv[argv.indexOf(f) + 1]
  if (!argv.includes('--in') || !argv.includes('--out')) throw new Error('use --in list.jsonl --out scan.jsonl')
  const done = new Set(readJsonl(opt('--out')).filter((l) => !l.error).map((l) => l.audio_id))
  const todo = [...new Map(readJsonl(opt('--in')).map((r) => [r.audio_id, r])).values()].filter((r) => !done.has(r.audio_id))
  const lang = argv.includes('--lang') ? opt('--lang') : undefined // target language; without it the French endings are held
  const fetchBytes = argv.includes('--from-store') ? fromStore() : fromProxy()
  console.log(`${todo.length} clips to scan`)
  let next = 0, n = 0
  const worker = async () => {
    while (next < todo.length) {
      const r = todo[next++]
      let line
      try {
        const x = await decode(await fetchBytes(r))
        line = { audio_id: r.audio_id, ...measure(x, r.clip_text, lang) }
      } catch (e) { line = { audio_id: r.audio_id, error: e.message.slice(0, 200) } }
      fs.appendFileSync(opt('--out'), JSON.stringify(line) + '\n')
      if (++n % 1000 === 0) console.log(n)
    }
  }
  await Promise.all(Array.from({ length: 12 }, worker))
  console.log('done', n)
}
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1) })
module.exports = { measure }
