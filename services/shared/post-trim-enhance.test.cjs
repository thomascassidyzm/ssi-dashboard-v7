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
  it('requires the runtime and is for Dan and Eleri only, for any microphone', () => {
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
      fs.writeFileSync(path.join(dir, 'voices.json'), '{"human_new_voice": true}')
      expect(enhancerForTake({ voiceId: 'human_new_voice' }, { POPTY_POST_TRIM_ENHANCE: 'on' })).toBeNull()
      expect(() => options.setOption('human_new_voice', true)).toThrow()
      const take = { voiceId: 'human_eleri_cym_s' }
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
  it('a quieter enhanced result is kept: only a missing one falls back to the plain master', () => {
    const plain = master(-18.5)
    for (const candidate of [master(-21.3, true), master(-16, true)]) expect(selectEnhancedMaster(plain, candidate).buffer).toBe(candidate.buffer)
    const none = selectEnhancedMaster(plain, master(-16))
    expect(none.buffer).toBe(plain.buffer); expect(none.metadata.enhance.applied).toBe(false)
  })
  it('falls back byte-for-byte when the enhancer fails', async () => {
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
