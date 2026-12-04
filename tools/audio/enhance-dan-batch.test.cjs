import { describe, it, expect } from 'vitest'
const { planTakes, uploadBody, clipsFor } = require('./enhance-dan-batch.cjs')
const uuid = '75E43610-70AE-4488-8E43-D5294CC0CED3'
const source = { audioId: 'clip-row', courseCode: 'cym_sv2_for_eng', role: 'target1', text: 'cwpla',
  recordedAt: '2026-11-29T18:46:25Z', url: `https://bucket.s3.amazonaws.com/mastered/${uuid}.mp3?signature=secret` }
describe('revision-aware Dan batch', () => {
  it('pins the cohort and derives the take identity, never the clip-row identity or URL signature', () => {
    const plan = planTakes([source, { ...source, audioId: 'second' }], 1)
    expect(plan).toHaveLength(1)
    expect(plan[0].sourceUuid).toBe(uuid)
    expect(JSON.stringify(plan)).not.toContain('secret')
    expect(() => planTakes([source], 0)).toThrow()
    expect(() => planTakes([{ ...source, url: 'https://x/elsewhere.mp3' }], 1)).toThrow()
  })
  it('uploads untouched raw as a revision of the known take, requesting the live enhancement explicitly', () => {
    const t = { ...planTakes([source], 1)[0], recordingDevice: 'iPhone Microphone', mimeType: 'audio/webm' }
    const raw = Buffer.from('original raw')
    const body = uploadBody(t, raw)
    expect(body.uuid).toBe('clip-row')
    expect(Buffer.from(body.audioData, 'base64')).toEqual(raw)
    expect(body.provenance.reclean_of).toBe(uuid)
    expect(body.provenance.enhance_rebuild).toBe(true)
    expect(() => uploadBody({ ...t, sourceUuid: null }, raw)).toThrow()
  })
  it('publishes the live downloaded bytes for applied takes and the actual old bytes for retained ones', () => {
    const samples = [
      { number: 1, text: 'one', enhance: { applied: true }, apply: { action: 'applied' } },
      { number: 2, text: 'two', enhance: { applied: false }, apply: { action: 'retained' } },
      { number: 3, text: 'three', enhance: { applied: true }, apply: { action: 'retained' } }
    ]
    const clips = clipsFor({ samples }, '/evidence')
    expect(clips[1].file).toBe('/evidence/1-live.mp3')
    expect(clips[2].file).toBe('/evidence/2-before.mp3')
    expect(clips[3].file).toBe('/evidence/3-before.mp3')
    expect(clips).toHaveLength(4)
  })
})
