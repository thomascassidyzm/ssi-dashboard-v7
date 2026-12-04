import { describe, it, expect } from 'vitest'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { enhancerForTake, enhancerBin, selectEnhancedMaster, enhanceArgs } = require('./post-trim-enhance.cjs')
const { processRecordingBuffer } = require('../audio-processor.cjs')

const master = (lufs, enhanced = false) => ({ buffer: Buffer.from(enhanced ? 'enhanced' : 'plain'),
  metadata: { processed: true, loudnessOutLufs: lufs, enhance: enhanced ? { applied: true } : null } })

describe('phone enhancement opt-in and level floor', () => {
  // Written case (#22·AP): Resemble changes the amplitude of the isolated phrase.
  // A metadata-only check cannot establish where gain was applied or whether PCM
  // clipped. Real float WAV through the processor proves the pre-limiter match.
  // Kept unrun under r-2026-11-03; the saved 13-take replay is operational evidence.
  it('restores a quieter enhanced phrase before shaping and capping', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enhance-match-'))
    try {
      const src = path.join(dir, 'raw.wav')
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i',
        "aevalsrc='if(between(t,0.6,2.4),0.03*sin(2*PI*200*t),0)':s=44100:d=3", src])
      const raw = fs.readFileSync(src)
      const plain = await processRecordingBuffer(raw, { inputFormat: 'wav' })
      const result = await processRecordingBuffer(raw, { inputFormat: 'wav', enhanceTrimmed: async (i, o) => {
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', i, '-af', 'volume=-12dB', '-c:a', 'pcm_f32le', o])
      } })
      const { sourceMatch } = result.metadata.enhance
      expect(result.metadata.enhance.applied).toBe(true)
      expect(sourceMatch.gainDb).toBeCloseTo(12, 1)
      expect(Math.abs(sourceMatch.outputLufs - sourceMatch.referenceLufs)).toBeLessThanOrEqual(0.2)
      expect(Math.abs(result.metadata.loudnessOutLufs - plain.metadata.loudnessOutLufs)).toBeLessThanOrEqual(0.2)
    } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  }, 30000)
  it('requires the switch, Dan, a phone capture, and natural read style', () => {
    const take = { voiceId: 'human_dan_cym_s', recordingDevice: 'iPhone Microphone' }
    expect(enhancerForTake(take, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeTypeOf('function')
    for (const change of [{ voiceId: 'human_eleri_cym_s' }, { recordingDevice: 'Blue Snowball' },
      { recordingDevice: null }, { readStyle: 'gapped' }]) {
      expect(enhancerForTake({ ...take, ...change }, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeNull()
    }
    expect(enhancerForTake(take, {})).toBeNull()
    expect(enhancerForTake(take, { POPTY_POST_TRIM_ENHANCE: 'off' })).toBeNull()
    expect(enhancerBin({})).not.toContain('.tmpbig')
    expect(enhanceArgs('in', 'out')).toEqual(['in', 'out', '--device', 'cpu', '--lambd', '1', '--tau', '0.5', '--solver', 'midpoint', '--nfe', '64'])
  })
  it('keeps the original bytes for the measured #9 regression, failure and unknown levels', () => {
    const plain = master(-18.5)
    for (const candidate of [master(-21.3, true), master(null, true), master(-16)]) {
      const chosen = selectEnhancedMaster(plain, candidate)
      expect(chosen.buffer).toBe(plain.buffer)
      expect(chosen.metadata.enhance.applied).toBe(false)
    }
    expect(selectEnhancedMaster(plain, master(-21.3, true)).metadata.enhance.reason).toBe('quieter-at-safe-peak-cap')
  })
  it('accepts a measured improvement and the half-dB tolerance boundary', () => {
    for (const lufs of [-16, -18.5, -19]) {
      const candidate = master(lufs, true)
      expect(selectEnhancedMaster(master(-18.5), candidate).buffer).toBe(candidate.buffer)
    }
    expect(selectEnhancedMaster(master(-18.5), master(-19.1, true)).metadata.enhance.applied).toBe(false)
    // Older masters may predate the capped chain and be louder than today's plain rebuild.
    expect(selectEnhancedMaster(master(-18.5), master(-18, true), -16).metadata.enhance.applied).toBe(false)
    expect(selectEnhancedMaster(master(-18.5), master(-16.4, true), -16).metadata.enhance.applied).toBe(true)
  })
  it('falls back byte-for-byte when a real rendered enhancement grows a tall peak', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enhance-test-'))
    try {
      const src = path.join(dir, 'raw.wav')
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i',
        "aevalsrc='if(between(t,0.6,2.4),0.03*sin(2*PI*200*t),0)':s=44100:d=3", src])
      const raw = fs.readFileSync(src)
      const options = { inputFormat: 'wav' }
      const plain = await processRecordingBuffer(raw, options)
      const same = await processRecordingBuffer(raw, { ...options, enhanceTrimmed: async (i, o) => fs.copyFileSync(i, o) })
      expect(same.metadata.enhance.applied).toBe(true)
      const peaky = await processRecordingBuffer(raw, { ...options, enhanceTrimmed: async (i, o) => {
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', i, '-af',
          "aeval='val(0)+0.8*exp(-pow((t-1)/0.003,2))*sin(2*PI*1000*t)'", '-c:a', 'pcm_f32le', o])
      } })
      expect(peaky.metadata.enhance.reason).toBe('quieter-at-safe-peak-cap')
      expect(peaky.buffer.equals(plain.buffer)).toBe(true)
      const failed = await processRecordingBuffer(raw, { ...options, enhanceTrimmed: async () => { throw new Error('test unavailable') } })
      expect(failed.buffer.equals(plain.buffer)).toBe(true)
      expect(failed.metadata.enhance.error).toBe('test unavailable')
    } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  }, 30000)
})
