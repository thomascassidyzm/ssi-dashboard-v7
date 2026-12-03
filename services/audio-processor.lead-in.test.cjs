/**
 * A re-record is padded UP to the house lead-in and never trimmed (cs #220·AO) — audioProcessor.padLeadIn,
 * driven over real PCM through ffmpeg alone (no lame needed).
 *
 * Run: npx vitest run services/audio-processor.lead-in
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { execFileSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'

const ap = require('./audio-processor.cjs')
const { shiftWordTimings } = require('./shared/word-timings.cjs')

let dir
const tone = (name, leadMs) => {
  const f = path.join(dir, name)
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=0.8', '-af', `adelay=${leadMs}:all=1`, '-ar', '44100', '-ac', '1', f])
  return f
}
beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lead-in-test-')) })

describe('padLeadIn', () => {
  it('pads a take that starts at once up to the house lead-in, adding exactly the missing silence', async () => {
    const f = tone('tight.wav', 0)
    const r = await ap.padLeadIn(f, path.join(dir, 'tight-pad.wav'))
    expect(r.padded).toBe(true)
    expect(r.leadMs).toBeLessThanOrEqual(5)
    expect(r.addedMs).toBe(ap.RERECORD_LEAD_IN_MS - r.leadMs)
    expect(Math.abs((await ap.measureLeadIn(r.path)) - ap.RERECORD_LEAD_IN_MS)).toBeLessThanOrEqual(5)
  })
  it('leaves a take alone that already has the lead-in — never trims one that has more', async () => {
    const f = tone('roomy.wav', 300)
    const r = await ap.padLeadIn(f, path.join(dir, 'roomy-pad.wav'))
    expect(r).toMatchObject({ padded: false, path: f, addedMs: 0, refused: null })
  })
  it('fails open on a file it cannot read', async () => {
    const r = await ap.padLeadIn(path.join(dir, 'missing.wav'), path.join(dir, 'x.wav'))
    expect(r.padded).toBe(false)
    expect(r.refused).toBeTruthy()
  })
})

describe('shiftWordTimings', () => {
  it('moves every start and end later by the pad, and passes anything else through', () => {
    expect(shiftWordTimings({ source: 'cartesia', words: ['a'], starts: [0.03], ends: [0.4] }, 0.15)).toEqual({ source: 'cartesia', words: ['a'], starts: [0.18], ends: [0.55] })
    expect(shiftWordTimings(null, 0.15)).toBe(null)
  })
})
