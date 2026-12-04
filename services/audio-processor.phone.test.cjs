import { describe, it, expect } from 'vitest'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { isPhoneCapture, PHONE_EQ } = require('./shared/phone-mastering.cjs')
const { processRecordingBuffer, humanTakeMaxGainDb } = require('./audio-processor.cjs')

describe('phone mastering from the take capture record', () => {
  it.each([
    'Microphone · capture:phone · class:phone',
    'iPhone Microphone · capture:phone · got:ec1ns0agc0@48k',
    'Phone mic',
    'Default · Mozilla/5.0 (Linux; Android 15) Mobile',
    'Microphone · Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
  ])('recognises %s', device => expect(isPhoneCapture(device)).toBe(true))

  it.each([
    null, '', 'unknown', 'capture:phone',
    'MacBook Pro Microphone · capture:phone · class:plugged_in',
    'MacBook Pro Microphone · capture:phone',
    'NEOM USB · capture:pro · got:ec0ns1agc0@48k',
    'Blue Snowball · capture:phone · Mozilla/5.0 (Macintosh; Intel Mac OS X)',
  ])('leaves other/unknown devices unchanged: %s', device => expect(isPhoneCapture(device)).toBe(false))

  it('changes the actual spectrum once, then measures the EQ output for the #967 gain cap', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-mastering-'))
    try {
      const source = path.join(dir, 'source.wav')
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i',
        'aevalsrc=0.012*(sin(2*PI*180*t)+sin(2*PI*1000*t)+sin(2*PI*3500*t)+sin(2*PI*10000*t)):s=44100:d=3', source])
      const raw = fs.readFileSync(source)
      const options = { inputFormat: 'wav', trimSilence: false }
      const plain = await processRecordingBuffer(raw, options)
      const usb = await processRecordingBuffer(raw, { ...options, recordingDevice: 'NEOM USB · capture:pro' })
      const phone = await processRecordingBuffer(raw, { ...options, recordingDevice: 'iPhone Microphone · class:phone' })
      expect(plain.metadata.processed).toBe(true)
      expect(usb.buffer.equals(plain.buffer)).toBe(true)
      expect(usb.metadata.filters.masteringPreset).toBeNull()
      expect(phone.metadata.processed).toBe(true)
      expect(phone.metadata.filters).toMatchObject({ masteringPreset: 'phone-warm-v1', equalization: PHONE_EQ })
      expect(phone.metadata.maxGainDb).toBe(humanTakeMaxGainDb(phone.metadata.inputTruePeakDbtp))
      expect(phone.metadata.loudnessGainDb).toBeLessThanOrEqual(phone.metadata.maxGainDb)
      expect(phone.metadata.inputTruePeakDbtp).not.toBe(plain.metadata.inputTruePeakDbtp)
      const band = (name, buffer, f) => {
        const file = path.join(dir, name + '.mp3')
        fs.writeFileSync(file, buffer)
        const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ss', '0.5', '-t', '2',
          '-af', `bandpass=f=${f}:t=q:w=20`, '-f', 'f32le', '-'])
        let sum = 0
        for (let i = 0; i < pcm.length; i += 4) sum += pcm.readFloatLE(i) ** 2
        return 10 * Math.log10(sum / (pcm.length / 4))
      }
      const delta = f => band('phone', phone.buffer, f) - band('plain', plain.buffer, f)
      const ref = delta(1000)
      expect(delta(180) - ref).toBeGreaterThan(2)
      expect(delta(3500) - ref).toBeLessThan(-1)
      expect(delta(10000) - ref).toBeLessThan(-0.7)
    } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  }, 30000)

  it('preserves above-full-scale EQ peaks until gain reduction, without clipping the intermediate WAV', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-hot-'))
    try {
      const source = path.join(dir, 'hot.wav')
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i',
        'aevalsrc=0.9*sin(2*PI*180*t):s=44100:d=2', source])
      const result = await processRecordingBuffer(fs.readFileSync(source), {
        inputFormat: 'wav', trimSilence: false, recordingDevice: 'iPhone Microphone',
      })
      expect(result.metadata.processed).toBe(true)
      expect(result.metadata.inputTruePeakDbtp).toBeGreaterThan(1)
      expect(result.metadata.maxGainDb).toBeLessThan(0)
      expect(result.metadata.loudnessGainDb).toBeLessThanOrEqual(result.metadata.maxGainDb)
    } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  }, 30000)
})
