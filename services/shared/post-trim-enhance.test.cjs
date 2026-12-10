import { describe, it, expect } from 'vitest'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { enhancerForTake, enhancerBin, selectEnhancedMaster, enhanceArgs } = require('./post-trim-enhance.cjs')
const { processRecordingBuffer } = require('../audio-processor.cjs')

const master = (lufs, enhanced = false) => ({ buffer: Buffer.from(enhanced ? 'enhanced' : 'plain'),
  metadata: { processed: true, loudnessOutLufs: lufs, enhance: enhanced ? { applied: true } : null } })

describe('human voice enhancement option and level floor', () => {
  it('requires the runtime and a saved human voice option, for any microphone', () => {
    const options = require('./human-enhancement-options.cjs')
    const before = process.env.POPTY_ENHANCEMENT_STATE_DIR
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enhance-options-'))
    process.env.POPTY_ENHANCEMENT_STATE_DIR = dir
    try {
      for (const voiceId of ['human_dan_cym_s', 'human_eleri_cym_s']) {
        for (const recordingDevice of ['iPhone Microphone', 'Blue Snowball', null]) {
          expect(enhancerForTake({ voiceId, recordingDevice }, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeTypeOf('function')
        }
      }
      const phone = { voiceId: 'human_phone_new', recordingDevice: 'iPhone Microphone · class:phone' }
      expect(enhancerForTake(phone, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeTypeOf('function')
      expect(enhancerForTake({ voiceId: 'azure_phone', recordingDevice: phone.recordingDevice }, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeNull()
      expect(enhancerForTake({ voiceId: 'human_laptop', recordingDevice: 'capture:phone · class:plugged_in' }, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeNull()
      options.observeDevice(phone.voiceId, phone.recordingDevice)
      expect(options.devices()[phone.voiceId]).toBe('phone')
      options.setOption(phone.voiceId, false)
      options.observeDevice(phone.voiceId, phone.recordingDevice)
      expect(enhancerForTake(phone, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeNull()
      const take = { voiceId: 'human_new_voice' }
      expect(enhancerForTake(take, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeNull()
      options.setOption(take.voiceId, true)
      expect(enhancerForTake(take, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeTypeOf('function')
      expect(enhancerForTake({ ...take, readStyle: 'gapped' }, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeNull()
      expect(enhancerForTake(take, {})).toBeNull()
      expect(enhancerForTake(take, { POPTY_POST_TRIM_ENHANCE: 'off' })).toBeNull()
      options.setOption('human_dan_cym_s', false)
      expect(enhancerForTake({ voiceId: 'human_dan_cym_s' }, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeNull()
      expect(() => options.setOption('azure_voice', true)).toThrow()
      expect(enhancerBin({})).not.toContain('.tmpbig')
      expect(enhanceArgs('in', 'out')).toEqual(['in', 'out', '--device', 'cpu', '--lambd', '1', '--tau', '0.5', '--solver', 'midpoint', '--nfe', '64'])
    } finally {
      if (before === undefined) delete process.env.POPTY_ENHANCEMENT_STATE_DIR
      else process.env.POPTY_ENHANCEMENT_STATE_DIR = before
      fs.rmSync(dir, { recursive: true, force: true })
    }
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

it('background inference really runs at nice 19 with two threads and cleans its scratch files', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enhance-priority-'))
  try {
    const bin = path.join(dir, 'fake-enhancer')
    fs.writeFileSync(bin, `#!/usr/bin/node
const fs = require('fs'), path = require('path'), os = require('os');
fs.mkdirSync(process.argv[3]);
fs.copyFileSync(path.join(process.argv[2], 'take.wav'), path.join(process.argv[3], 'take.wav'));
fs.writeFileSync(process.env.TEST_RECEIPT, JSON.stringify({ nice: os.getPriority(), threads: process.env.TORCH_NUM_THREADS, work: path.dirname(process.argv[2]) }));
`, { mode: 0o755 })
    const input = path.join(dir, 'input.wav'), output = path.join(dir, 'output.wav'), receipt = path.join(dir, 'receipt.json')
    fs.writeFileSync(input, 'trimmed phrase only')
    const result = await require('./post-trim-enhance.cjs').enhanceWav(input, output, {
      background: true, env: { ...process.env, RESEMBLE_ENHANCE_BIN: bin, TEST_RECEIPT: receipt }
    })
    const ran = JSON.parse(fs.readFileSync(receipt))
    expect(ran.nice).toBe(19); expect(ran.threads).toBe('2')
    expect(result.settings.threads).toBe(2)
    expect(fs.readFileSync(output, 'utf8')).toBe('trimmed phrase only')
    expect(fs.existsSync(ran.work)).toBe(false)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
