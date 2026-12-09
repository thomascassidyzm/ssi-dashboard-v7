import { describe, it, expect, beforeEach } from 'vitest'
const fyi = require('./tts-run-fyi.cjs')

describe('tts-run-fyi (job #102)', () => {
  beforeEach(() => fyi._reset())
  it('sends one line once a run passes ~£20, and only once', async () => {
    const sent = []
    const notify = async (t) => { sent.push(t) }
    // azure ≈ £3.16/M: 7M chars ≈ £22
    for (let i = 0; i < 7; i++) fyi.charge({ job: '#1', course: 'fra_for_eng', provider: 'azure', chars: 1e6 }, { notify })
    for (let i = 0; i < 3; i++) fyi.charge({ job: '#1', provider: 'azure', chars: 1e6 }, { notify })
    await new Promise(r => setTimeout(r, 0))
    expect(sent.length).toBe(1)
    expect(sent[0]).toMatch(/^FYI: one TTS run/)
  })
  it('never throws when delivery fails, and ignores lone clips', async () => {
    const notify = async () => { throw new Error('down') }
    expect(() => fyi.charge({ holdId: 9, provider: 'elevenlabs', chars: 300000 }, { notify })).not.toThrow()
    expect(fyi.charge({ provider: 'elevenlabs', chars: 1e7 }, { notify })).toBe(null)
  })
})
