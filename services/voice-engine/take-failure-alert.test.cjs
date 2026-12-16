const { describe, it, expect } = require('vitest')
const { createTakeFailureAlert, isAlertable, REPEAT_MS } = require('./take-failure-alert.cjs')

describe('take failure alert debounce (cs #436)', () => {
  it('alerts on the first failure, holds repeats for 15 min, alerts again after, and says recovered on 2xx', async () => {
    let t = 1000; const sent = []
    const a = createTakeFailureAlert({ now: () => t, notify: async (n) => { sent.push(n) }, logger: { warn() {} } })
    expect(a.onTakeFinished({ voiceId: 'human_dan_cym_s', status: 500, course: 'cym_s_for_eng', message: 'EACCES voices.json' })).toMatch(/FAILING.*human_dan_cym_s.*cym_s_for_eng.*500.*EACCES.*1 failed/)
    t += 60_000
    expect(a.onTakeFinished({ voiceId: 'human_dan_cym_s', status: 500 })).toBe(null)
    t += REPEAT_MS
    expect(a.onTakeFinished({ voiceId: 'human_dan_cym_s', status: 503, message: 'x' })).toMatch(/3 failed take POSTs/)
    expect(a.onTakeFinished({ voiceId: 'human_dan_cym_s', status: 200 })).toMatch(/RECOVERED.*3 failed/)
    expect(a.onTakeFinished({ voiceId: 'human_dan_cym_s', status: 200 })).toBe(null)
    await new Promise((r) => setTimeout(r, 0))
    expect(sent.map((s) => s.toPerson)).toEqual(['kai', 'kai', 'kai'])
  })
  it('keeps each voice separate and ignores content 4xx', () => {
    const a = createTakeFailureAlert({ notify: async () => {}, logger: { warn() {} } })
    expect(a.onTakeFinished({ voiceId: 'a', status: 400 })).toBe(null)
    expect(a.onTakeFinished({ voiceId: 'a', status: 500 })).not.toBe(null)
    expect(a.onTakeFinished({ voiceId: 'b', status: 404 })).not.toBe(null)
    expect(isAlertable(413)).toBe(false); expect(isAlertable(423)).toBe(true); expect(isAlertable(502)).toBe(true)
  })
})
