// npx vitest run tools/recording/duplicate-takes-audit.test.cjs
import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { duplicateTakes, asksAlreadyHeld, readerPaceMs } = require('./duplicate-takes-audit.cjs')

const take = (audioId, text, recordedAt, extra = {}) => ({ audioId, text, recordedAt, courseCode: 'cym_nv2_for_eng', role: 'target2', flagged: null, otherWant: false, ...extra })

describe('duplicate-takes-audit', () => {
  it('a later take of the same spoken words is a duplicate; case, punctuation and apostrophe shape do not hide it', () => {
    const d = duplicateTakes([
      take('a', "Dw i'n mynd", '2026-11-10T10:00:00Z'),
      take('b', 'dw i’n mynd?', '2026-11-20T10:00:00Z', { courseCode: 'cym_n_for_eng', role: 'target1' }),
      take('c', 'dw i yn mynd', '2026-11-21T10:00:00Z'),
    ])
    expect(d.map((x) => x.audioId)).toEqual(['b'])
    expect(d[0]).toMatchObject({ asked: 'unasked', crossCourse: true, crossRole: true, sameSitting: false })
  })
  it('a re-take after an open re-record want is asked on purpose; the window drops older repeats', () => {
    const d = duplicateTakes([
      take('a', 'Bore da bawb', '2026-10-01T10:00:00Z', { flagged: { by: 'aran' } }),
      take('b', 'Bore da bawb', '2026-10-02T10:00:00Z'),
      take('c', 'Bore da bawb', '2026-12-07T10:00:00Z'),
    ], { since: '2026-11-07' })
    expect(d.map((x) => [x.audioId, x.asked])).toEqual([['c', 'on_purpose']])
  })
  it('re-record card lines are matched to held takes by spoken words', () => {
    const held = asksAlreadyHeld([{ lineId: 'x', why: 'skipped', text: 'Good morning everyone' }, { lineId: 'y', why: 'skipped', text: 'Good night' }],
      [take('a', 'Good morning, everyone.', '2026-12-01T00:00:00Z')])
    expect(held).toEqual([{ lineId: 'x', why: 'skipped', text: 'Good morning everyone', heldBy: 'a' }])
  })
  it('pace is the median gap inside a sitting, ignoring breaks', () => {
    const ts = ['10:00:00', '10:00:20', '10:00:40', '10:01:00', '10:01:30', '10:02:00', '15:00:00'].map((h, i) => take(String(i), 'x' + i, `2026-12-01T${h}Z`))
    expect(readerPaceMs(ts)).toBe(20000)
    expect(readerPaceMs(ts.slice(0, 3))).toBeNull()
  })
})
