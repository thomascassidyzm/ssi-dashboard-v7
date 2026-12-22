'use strict'
// Two measurements the Resemble queue rests on (cs #621). Audio only: no transcript is ever used as evidence.
//   locateCut  where the clip learners hear NOW sits inside its raw take, so an enhanced copy keeps the
//              trim and every repair already made to that clip instead of trimming the raw afresh.
//   compare    is the enhanced copy the same speech, whole: length, speech length, shape, lost words, clipping.
const { spawn } = require('child_process')
const loudness = require('../audio-intelligence/tiers/loudness.cjs')
const RATE = 16000, HOP = 80 // 5 ms
const LIMITS = Object.freeze({ cutMatch: 0.95, lengthMs: 80, speechMs: 150, edgeFaintDb: -20, edgeDb: 6, shape: 0.9, lostDb: 15, lostMs: 120, truePeakDbtp: -0.5, quieterLu: 1.5 })

/** Any container -> mono 16 kHz samples. */
function decode(input) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', 'pipe:0', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', 'pipe:1'])
    const out = []; let err = ''
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => { err += d })
    p.stdin.on('error', () => {})
    p.on('error', reject)
    p.on('close', code => {
      if (code) return reject(new Error(`cannot decode audio: ${err.slice(0, 200)}`))
      const b = Buffer.concat(out)
      resolve(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length - b.length % 4))))
    })
    p.stdin.end(input)
  })
}

/** Square-rooted 5 ms RMS: quiet consonants count, loud vowels do not swamp them. */
function envelope(samples) {
  const n = Math.floor(samples.length / HOP), env = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let j = i * HOP; j < (i + 1) * HOP; j++) s += samples[j] * samples[j]
    env[i] = Math.pow(s / HOP, 0.25)
  }
  return env
}

function correlation(a, aFrom, b, bFrom, n) {
  let ma = 0, mb = 0
  for (let i = 0; i < n; i++) { ma += a[aFrom + i]; mb += b[bFrom + i] }
  ma /= n; mb /= n
  let ab = 0, aa = 0, bb = 0
  for (let i = 0; i < n; i++) { const x = a[aFrom + i] - ma, y = b[bFrom + i] - mb; ab += x * y; aa += x * x; bb += y * y }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0
}

/** { from, to, durationSec, match } in seconds of the raw take, or null when the clip is not one straight cut of it. */
function locateCut(raw, served) {
  const r = envelope(raw), s = envelope(served), n = Math.min(r.length, s.length)
  if (n < 40 || s.length - n > 20) return null
  let best = { match: -1, at: 0 }
  for (let at = 0; at <= r.length - n; at++) {
    const match = correlation(r, at, s, 0, n)
    if (match > best.match) best = { match, at }
  }
  const durationSec = raw.length / RATE, from = best.at * HOP / RATE
  const cut = { from, to: Math.min(durationSec, from + served.length / RATE), durationSec, match: +best.match.toFixed(4) }
  return cut.match >= LIMITS.cutMatch ? cut : { ...cut, refused: true }
}

/** 60 ms smoothed level in dB below this clip's own loud speech. Relative, because the enhancer empties the
 *  room behind the voice and any detector that listens for the noise floor then moves its own threshold. */
function speechLevel(env) {
  const db = env.map((_, i) => {
    let s = 0, c = 0
    for (let j = Math.max(0, i - 6); j <= Math.min(env.length - 1, i + 6); j++) { s += env[j] ** 4; c++ }
    return 10 * Math.log10(s / c + 1e-10)
  })
  const top = [...db].sort((p, q) => p - q)[Math.floor(db.length * 0.95)]
  return db.map(x => x - top)
}

/** First and last moment within 25 dB of the voice's own level. */
function span(level) {
  let first = -1, last = -1
  level.forEach((x, i) => { if (x > -25) { if (first < 0) first = i; last = i } })
  return first < 0 ? null : [first, last]
}
const spanMs = s => s && (s[1] - s[0] + 1) * 5

/** Biggest level difference, in dB, over a start or end that only one version counts as speech; 0 where both are faint
 *  there. A quiet breath sitting on the 25 dB line moves the length by 200 ms without changing anything (cs #864). */
function edgeDb(before, after, lag) {
  const a = span(before), b = span(after).map(i => i - lag)
  const peak = (level, from, to) => { let top = -99; for (let i = Math.max(0, from); i <= Math.min(level.length - 1, to); i++) top = Math.max(top, level[i]); return top }
  return Math.max(...[0, 1].map(e => {
    const from = Math.min(a[e], b[e]), to = Math.max(a[e], b[e])
    const x = peak(before, from, to), y = peak(after, from + lag, to + lag)
    return Math.max(x, y) > LIMITS.edgeFaintDb ? +Math.abs(x - y).toFixed(1) : 0
  }))
}

/** Longest stretch where the served clip is speaking and the enhanced one has dropped away. */
function lostSpeechMs(before, after, lag) {
  let run = 0, worst = 0
  for (let i = 0; i < before.length; i++) {
    const j = i + lag
    run = before[i] > -25 && (j < 0 || j >= after.length || before[i] - after[j] > LIMITS.lostDb) ? run + 1 : 0
    worst = Math.max(worst, run)
  }
  return worst * 5
}

async function compare(servedBuffer, enhancedBuffer) {
  const [a, b, la, lb] = await Promise.all([decode(servedBuffer), decode(enhancedBuffer), loudness.measure(servedBuffer), loudness.measure(enhancedBuffer)])
  const ea = envelope(a), eb = envelope(b)
  let shape = -1, lag = 0
  for (let l = -20; l <= 20; l++) {
    const n = Math.min(ea.length - Math.max(0, -l), eb.length - Math.max(0, l))
    if (n < 40) continue
    const c = correlation(ea, Math.max(0, -l), eb, Math.max(0, l), n)
    if (c > shape) { shape = c; lag = l }
  }
  const va = speechLevel(ea), vb = speechLevel(eb)
  const m = { lengthMs: [a, b].map(x => Math.round(x.length / RATE * 1000)), speechMs: [spanMs(span(va)), spanMs(span(vb))],
    lufs: [la.lufs, lb.lufs], truePeakDbtp: lb.truePeakDbtp,
    shape: +shape.toFixed(4), lagMs: lag * 5, lostMs: lostSpeechMs(va, vb, lag) }
  const bad = []
  if (Math.abs(m.lengthMs[0] - m.lengthMs[1]) > LIMITS.lengthMs) bad.push('length-changed')
  if (!m.speechMs[0] || !m.speechMs[1]) bad.push('speech-not-measured')
  else if (Math.abs(m.speechMs[0] - m.speechMs[1]) > Math.max(LIMITS.speechMs, m.speechMs[0] * 0.05)) {
    m.edgeDb = edgeDb(va, vb, lag)
    if (m.edgeDb >= LIMITS.edgeDb) bad.push('speech-length-changed')
  }
  if (shape < LIMITS.shape) bad.push('words-may-differ')
  if (m.lostMs > LIMITS.lostMs) bad.push('speech-lost')
  if (!Number.isFinite(lb.truePeakDbtp) || lb.truePeakDbtp > LIMITS.truePeakDbtp) bad.push('clipping')
  if (!(lb.lufs >= la.lufs - LIMITS.quieterLu)) bad.push('too-quiet')
  return { ...m, bad }
}

module.exports = { RATE, LIMITS, decode, envelope, locateCut, compare }
