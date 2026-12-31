// The automatic setup verdict (job #435). Numbers below are shaped on the real
// calibration set documented at SETUP_VERDICT in recordist-setup-check.cjs.
import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { judgeSetupCheck, analyseSamples, SETUP_HINTS, artistVerdict, MEASURE_VERSION, isMeasuredVerdict } = require('./recordist-setup-check.cjs')

const dan = (i) => ({ id: `p${i}`, floorDb: -92, speechDb: -20, cleanSnrDb: 72, clipFracPct: 0 })
const set = (n, over = {}, which = () => true) =>
  Array.from({ length: n }, (_, i) => ({ ...dan(i), ...(which(i) ? over : {}) }))

describe('judgeSetupCheck', () => {
  it('passes a clean Dan-like set, and Aran-/Tom-like extremes seen in accepted takes', () => {
    expect(judgeSetupCheck(set(10)).verdict).toBe('pass')
    const aranWorst = { floorDb: -80, speechDb: -23, cleanSnrDb: 61, clipFracPct: 0 }
    const tomClippy = { floorDb: -120, speechDb: -13, cleanSnrDb: 107, clipFracPct: 0.011 }
    expect(judgeSetupCheck(set(10, aranWorst)).verdict).toBe('pass')
    expect(judgeSetupCheck(set(10, tomClippy)).verdict).toBe('pass')
  })
  it('asks for a quieter room when the floor is high', () => {
    const j = judgeSetupCheck(set(10, { floorDb: -48, cleanSnrDb: 28 }))
    expect(j.verdict).toBe('retry')
    expect(j.reasons).toEqual([SETUP_HINTS.noise])
  })
  it('asks to speak quieter when the takes clip', () => {
    const j = judgeSetupCheck(set(10, { clipFracPct: 0.8 }))
    expect(j.verdict).toBe('retry')
    expect(j.reasons).toEqual([SETUP_HINTS.clipping])
  })
  it('asks to come closer when the voice is far down', () => {
    const j = judgeSetupCheck(set(10, { speechDb: -45, cleanSnrDb: 47 }))
    expect(j.verdict).toBe('retry')
    expect(j.reasons).toEqual([SETUP_HINTS.far])
  })
  it('leans to pass: one bad take, too few takes and unmeasured takes never fail', () => {
    expect(judgeSetupCheck(set(10, { floorDb: -40, cleanSnrDb: 20 }, (i) => i === 0)).verdict).toBe('pass')
    expect(judgeSetupCheck(set(1, { floorDb: -40, cleanSnrDb: 20 })).verdict).toBe('unmeasured')
    expect(judgeSetupCheck({ p01: null, p02: { levelDb: -20 } }).verdict).toBe('unmeasured')
    expect(judgeSetupCheck(undefined).verdict).toBe('unmeasured')
    expect(artistVerdict({ status: 'submitted', metrics: { verdict: { verdict: 'unmeasured', reasons: [], judged: 0 } } })).toBeNull()
    expect(artistVerdict({ status: 'submitted', metrics: { verdict: { verdict: 'pass', reasons: [], judged: 0 } } })).toBeNull()
  })
})

describe('analyseSamples', () => {
  it('reads clipping and floor from the samples', () => {
    const x = new Float32Array(16000 * 2)
    for (let i = 8000; i < 16000; i += 1) x[i] = i % 2 ? 1 : -1 // loud, clipped middle
    const m = analyseSamples(x)
    expect(m.clipFracPct).toBeGreaterThan(20)
    expect(m.floorDb).toBeLessThan(-100)
  })
  it('keeps clipping unrounded so 0.14% is judged against the 0.1% limit, not rounded under it', () => {
    const x = new Float32Array(32000)
    for (let i = 0; i < 16000; i += 1) x[i] = 0.3 * Math.sin(i / 7)
    for (let i = 0; i < 45; i += 1) x[i * 10] = 1 // 45 / 32000 = 0.14%
    const m = analyseSamples(x)
    expect(m.clipFracPct).toBeCloseTo(0.140625, 5)
    const j = judgeSetupCheck(set(10, { clipFracPct: m.clipFracPct }))
    expect(j.verdict).toBe('retry')
    expect(j.reasons).toEqual([SETUP_HINTS.clipping])
  })
})

describe('short words are judged on their voice, not the silence round it (cs #948)', () => {
  const tone = (seconds, db) => {
    const x = new Float32Array(16000 * 2)
    const amp = 10 ** (db / 20) * Math.SQRT2
    for (let i = 0; i < x.length; i++) {
      const voiced = i >= 8000 && i < 8000 + seconds * 16000
      x[i] = voiced ? amp * Math.sin(2 * Math.PI * 200 * i / 16000) : 1e-4 * Math.sin(2 * Math.PI * 90 * i / 16000)
    }
    return analyseSamples(x)
  }
  const flags = (m) => judgeSetupCheck([{ id: 'w', ...m }]).perTake[0].flags
  it('a quarter-second word at a good level is not far', () => {
    const m = tone(0.24, -30)
    expect(m.speechDb).toBeLessThan(-32)
    expect(flags(m)).not.toContain('far')
  })
  it('the same word from too far away is still far, and so is a click', () => {
    expect(flags(tone(0.24, -36))).toContain('far')
    expect(flags(tone(0.02, -24))).toContain('far')
  })
  it('a longer take reads exactly as before', () => {
    const m = tone(1, -31)
    expect(m.voicedDb).toBe(m.speechDb)
  })
})

describe('only a mic whose name proves it is external gets the -35 distance line (cs #948)', () => {
  const { verdictThresholdsFor, SETUP_VERDICT, RAW_SETUP_VERDICT } = require('./recordist-setup-check.cjs')
  const raw = (label, cls = 'plugged_in') => verdictThresholdsFor(`${label} · capture:pro · got:ec0ns1agc0@48k · class:${cls} · Mozilla/5.0`)
  it('names seen in the booth', () => {
    for (const l of ['Blue Snowball: USB Audio:1,0: Mic', 'Default - Blue Snowball: USB Audio:0,0: Mic', 'NEOM USB (0d8c:0014)']) expect(raw(l).SPEECH_MIN_DB).toBe(-35)
  })
  it('built-in, phone and unknown mics keep -32, and an unknown raw mic keeps its raw noise lines', () => {
    for (const l of ['Internal Mic', 'MacBook Air Microphone (Built-in)', 'Default', 'default mic', 'Microphone', 'Microphone (Realtek USB Audio)', 'USB2.0 HD UVC WebCam']) expect(raw(l).SPEECH_MIN_DB).toBe(SETUP_VERDICT.SPEECH_MIN_DB)
    expect(raw('Blue Snowball USB', 'phone')).toBe(SETUP_VERDICT)
    expect(raw('Default').NOISE_FLOOR_MAX_DB).toBe(RAW_SETUP_VERDICT.NOISE_FLOOR_MAX_DB)
  })
})

describe('job #444 guards', () => {
  it('measure version is bumped past the rounded-clipFracPct take shape', () => {
    expect(MEASURE_VERSION).toBeGreaterThanOrEqual(3)
  })
  it('a legacy stored pass judged on one take is never shown as sounds good', () => {
    const row = (judged) => ({ status: 'submitted', metrics: { verdict: { verdict: 'pass', reasons: [], judged } } })
    expect(artistVerdict(row(1))).toBeNull()
    expect(artistVerdict(row(2))).toEqual({ verdict: 'pass', reasons: [] })
    expect(isMeasuredVerdict({ verdict: 'pass', judged: 1 })).toBe(false)
    expect(isMeasuredVerdict({ verdict: 'retry', judged: 3 })).toBe(true)
  })
})
