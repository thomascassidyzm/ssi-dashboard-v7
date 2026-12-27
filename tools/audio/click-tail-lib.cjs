/**
 * Click at the very end of a clip (cs #673, fra_for_eng, mostly the xai male voice). Shape: speech decays into a dip, then an
 * isolated burst with an instant attack fires within ~100 ms of the end of the file. It is in the voice model's raw render
 * (/d/ee01eff3); the silence trim keeps it because it is louder than the trim threshold.
 * Pure functions on 48 kHz mono float samples. Thresholds tuned on the male LEGO clips, "de quand je serai prêt" (S0080L02) first.
 */
const SR = 48000, F = 240 // 5 ms frames, counted back from the end of the file

function frames(x) {
  const n = x.length, N = Math.floor(n / F), rms = [], peak = []
  for (let k = 0; k < N; k++) {
    const o = n - (N - k) * F
    let e = 0, m = 0
    for (let j = o; j < o + F; j++) { e += x[j] * x[j]; m = Math.max(m, Math.abs(x[j])) }
    rms.push(10 * Math.log10(e / F + 1e-12)); peak.push(20 * Math.log10(m + 1e-9))
  }
  return { rms, peak, N, offset: n - N * F }
}
const median = (a) => [...a].sort((p, q) => p - q)[a.length >> 1]
const argmin = (a, from, to) => { let b = from; for (let i = from + 1; i < to; i++) if (a[i] < a[b]) b = i; return b }

/** The last burst that rises out of a dip, measured; null when there is none in the last 160 ms. */
function lastBurst(x, floor = -30) {
  const { rms: r, peak: p, N, offset } = frames(x)
  let best = null
  for (let k = N - 2; k > Math.max(8, N - 32); k--) {
    const seg = r.slice(k + 1), pk = Math.max(...seg), depth = pk - r[k]
    if (depth < 12 || pk <= floor) continue
    const on = k + 1 + seg.findIndex((v) => v > pk - 10)
    let last = on
    for (let j = on; j < N; j++) if (r[j] >= pk - 20) last = j
    const c = {
      on, depth, dip: r[k], durMs: (last - on + 1) * 5, fromEndMs: (N - on) * 5,
      peakDb: Math.max(...p.slice(k + 1)), jump: r[on] - Math.min(r[on - 1], r[on - 2]),
      lead: pk - median(r.slice(Math.max(0, on - 8), on)),
    }
    if (!best || c.depth > best.depth + 3) best = c
  }
  if (!best) return null
  // Attack: how long the burst takes to reach its largest sample. A click hits at once; a fricative's noise swells.
  const from = offset + best.on * F - F
  let top = 0, at = from
  for (let i = Math.max(0, from); i < Math.min(x.length, from + F + best.durMs * 48); i++) if (Math.abs(x[i]) > top) { top = Math.abs(x[i]); at = i }
  best.attackMs = (at - from - F) / 48
  // Where to be silent from: the quietest frame before the burst. A small precursor tick just before it goes too.
  let cut = argmin(r, best.on - 6, best.on)
  const usual = median(p.slice(Math.max(0, best.on - 8), best.on))
  for (let i = cut - 1; i >= Math.max(1, cut - 6); i--) if (p[i] >= usual + 8) { cut = argmin(r, Math.max(0, i - 6), i); break }
  return { ...best, cutSample: offset + cut * F }
}

/** Endings French releases as a short burst of their own (avec, vite, que): a burst there may be the word's last sound. */
const releases = (text, lang) => {
  const w = String(text || '').toLowerCase().replace(/[^\p{L}' -]/gu, ' ').trim().split(/[\s'-]+/).pop() || ''
  // Not French: a final stop (German "nicht", English "look") releases as its own burst. "-ng" does not.
  if (lang && !/^(fr|cym|bre)/.test(lang)) return /(?<!n)g$|[tkpdbcqxz]$/.test(w)
  return /(te|de|pe|be|que|gue|ke)$|[ckq]$|^(sept|huit|net|sud|est|ouest)$/.test(w)
}

/**
 * The two German shapes Tom heard and the click rule misses, fitted on his 20 blind answers (27 Dec, page 1b232327).
 * quietBurst: a longer, quieter burst out of near silence (clip 9, "der hier sitzt"). From 60 ms only: the shorter
 * ones of the same shape (clips 17 and 18) he heard as clean. slowClick: the click shape with a slower rise (clip 16).
 * ONE clip each, so both are reported as 'quiet' and never repaired until a listener has judged a sample of them.
 * Known limits: clip 10 (click, no burst at the end) is not found; clip 15 (clean) measures like clip 1 (click).
 */
const quietBurst = (b) => !!b && b.durMs >= 60 && b.durMs <= 90 && b.fromEndMs <= 160 && b.peakDb > -20 && b.jump >= 20 && b.depth >= 20 && b.dip <= -50 && b.attackMs <= 8
const clickShape = (b) => !!b && b.durMs <= 50 && b.fromEndMs <= 100 && b.peakDb > -20 && b.jump >= 10 && b.depth >= 13 && b.dip <= -27 && b.lead >= 8
const slowClick = (b) => clickShape(b) && b.attackMs <= 16 && b.dip <= -50 && b.lead >= 14

/** 'quiet' (German only, see quietBurst) · 'click' (repair) · 'held' (looks like one, but the word ends in a sound that bursts, so a person decides) · 'clean'. */
function classify(x, text, lang) {
  const b = lastBurst(x)
  const hit = clickShape(b) && b.attackMs <= 8
  if (!hit && /^deu/.test(lang || '')) {
    if (slowClick(b)) return { verdict: 'quiet', burst: b }
    const q = lastBurst(x, -36)
    if (quietBurst(q)) return { verdict: 'quiet', burst: q }
  }
  return { verdict: !hit ? 'clean' : releases(text, lang) ? 'held' : 'click', burst: b }
}

/** Fade out over 8 ms ending at cutSample, silence after it. Same length; every sample before the fade is untouched. */
function repair(x, cutSample, fadeMs = 8) {
  const out = Float32Array.from(x), len = Math.round(SR * fadeMs / 1000), start = Math.max(0, cutSample - len)
  for (let i = start; i < out.length; i++) out[i] = i < cutSample ? out[i] * Math.cos(((i - start) / len) * Math.PI / 2) : 0
  return out
}

/** ffmpeg decode of an mp3 buffer to 48 kHz mono float. */
function decode(bytes) {
  const b = require('child_process').execFileSync('ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', String(SR), 'pipe:1'], { input: bytes, maxBuffer: 1 << 28 })
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}

function wav(x) {
  const h = Buffer.alloc(44), data = Buffer.alloc(x.length * 2)
  for (let i = 0; i < x.length; i++) data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), i * 2)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22)
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}

module.exports = { frames, lastBurst, classify, releases, repair, decode, wav, SR }
