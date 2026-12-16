'use strict'
// cs #448: raw copy before any check; raw write failure is non-2xx; the outcome is recorded against it.
const { describe, it, expect } = require('vitest')
const { retainIntake, recordOutcome, outcomeFor } = require('./raw-take-intake.cjs')
const { isCandidate, daysBetween } = require('../../tools/recording/file-refused-raw.cjs')

function fakeS3({ failRaw = false } = {}) {
  const objs = {}
  return {
    objs,
    async uploadRawTake({ key, buffer }) { if (failRaw) throw new Error('R2 down'); objs[key] = buffer },
    async putJsonObject(key, v) { objs[key] = v; return v },
  }
}
const quiet = { log() {}, warn() {}, error() {} }

describe('raw-take-intake', () => {
  it('keeps the raw copy and records a 403 refusal against it', async () => {
    const s3 = fakeS3()
    const intake = await retainIntake({ s3, voiceId: 'human_x', lineId: 'L1', buffer: Buffer.from('abc'), mimeType: 'audio/webm', logger: quiet, uuid: 'u1', now: new Date('2026-12-09T10:00:00Z') })
    expect(intake.rawKey).toBe('raw/u1.webm')
    expect(s3.objs['raw/u1.webm']).toBeTruthy()
    await recordOutcome({ s3, intake, status: 403, body: { error: 'nobody cast', reason: 'not_cast_no_grant' }, logger: quiet })
    const rec = s3.objs['raw-intake/human_x/2026-12-09/u1.json']
    expect(rec.outcome).toBe('refused')
    expect(rec.reason).toBe('not_cast_no_grant')
    expect(s3.objs['raw/u1.webm']).toBeTruthy()
    expect(isCandidate(rec, { from: new Date('2026-12-09'), to: new Date('2026-12-10'), outcomes: ['refused'] })).toBe(true)
  })
  it('throws when the raw write fails, so the route answers non-2xx', async () => {
    await expect(retainIntake({ s3: fakeS3({ failRaw: true }), voiceId: 'v', lineId: 'L', buffer: Buffer.from('a'), logger: quiet })).rejects.toThrow('R2 down')
  })
  it('names outcomes', () => {
    expect(outcomeFor(200, { ok: true, audioId: 'a' })).toBe('stored')
    expect(outcomeFor(200, { ok: true, parked: true })).toBe('parked')
    expect(outcomeFor(500, {})).toBe('failed')
    expect(daysBetween(new Date('2026-12-09T23:00Z'), new Date('2026-12-10T01:00Z'))).toEqual(['2026-12-09', '2026-12-10'])
  })
})
