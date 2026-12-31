// The rules for joins.json, the sentences of lines whose text cannot show them (cs #149).
import { describe, it, expect } from 'vitest'

const { readJoins } = require('./sentence-joins.cjs')
const { timingsByWord } = require('./drill-cuts.cjs')

const HELD = 'tha_for_eng:pod-1-new-voices'
const rows = [{ id: 'a', target_text: 'หนึ่ง สอง' }, { id: 'b', target_text: 'สาม' }]
const file = (over = {}) => ({ podId: HELD, lines: { a: ['หนึ่ง', 'สอง'] }, whole: { b: 'สาม' }, ...over })

describe('readJoins', () => {
  it('gives every line its sentences', () => {
    expect([...readJoins(file(), HELD, rows)]).toEqual([['a', ['หนึ่ง', 'สอง']], ['b', ['สาม']]])
  })
  it('refuses a line that is in neither list or in both', () => {
    expect(() => readJoins(file({ whole: {} }), HELD, rows)).toThrow(/b: not in the file/)
    expect(() => readJoins(file({ whole: { a: 'หนึ่ง สอง', b: 'สาม' } }), HELD, rows)).toThrow(/a: in both/)
  })
  it('refuses a line whose text has changed since', () => {
    expect(() => readJoins(file(), HELD, [{ ...rows[0], target_text: 'หนึ่ง สี่' }, rows[1]])).toThrow(/a: /)
    expect(() => readJoins(file(), HELD, [rows[0], { ...rows[1], target_text: 'สี่' }])).toThrow(/b: /)
  })
  it('refuses to mark whole a line whose text shows several sentences', () => {
    const b = 'สาม! สี่'
    expect(() => readJoins(file({ whole: { b } }), HELD, [rows[0], { id: 'b', target_text: b }])).toThrow(/b: marked whole/)
  })
  it('refuses a held Thai copy with no file, and pod-1 with one', () => {
    expect(() => readJoins(null, HELD, rows)).toThrow(/no joins.json/)
    expect(() => readJoins(file({ podId: 'tha_for_eng:pod-1' }), 'tha_for_eng:pod-1', rows)).toThrow(/held copy only/)
  })
  it('changes nothing for any other pod with no file', () => {
    expect(readJoins(null, 'tur_for_eng:pod-1-new-voices', rows).size).toBe(0)
    expect(readJoins(null, 'tha_for_eng:pod-1', rows).size).toBe(0)
  })
})

describe('timingsByWord', () => {
  const timed = (units) => ({ source: 'cartesia', words: units, starts: units.map((_, i) => i), ends: units.map((_, i) => i + 1) })
  const letters = (s) => timed([...s])
  it('puts letters back into words, whether or not the space is timed', () => {
    expect(timingsByWord('ดี มา', letters('ดีมา')).timings).toEqual({ source: 'cartesia', words: ['ดี', 'มา'], starts: [0, 2], ends: [2, 4] })
    expect(timingsByWord('ดี มา', letters('ดี มา')).timings).toMatchObject({ starts: [0, 3], ends: [2, 5] })
  })
  it('ignores punctuation on either side', () => {
    expect(timingsByWord('ดี! มา', letters('ดีมา')).timings.starts).toEqual([0, 2])
    expect(timingsByWord('ดี! มา', letters('ดี! มา')).timings).toMatchObject({ starts: [0, 4], ends: [2, 6] })
  })
  it('leaves word timings alone', () => {
    const t = timed(['ดี', 'มา'])
    expect(timingsByWord('ดี มา', t).timings).toBe(t)
  })
  it('refuses other letters, missing or extra ones, and a unit over two words', () => {
    for (const t of [letters('ดีมี'), letters('ดีม'), letters('ดีมาก'), timed(['ดีม', 'า'])]) expect(timingsByWord('ดี มา', t).ok).toBe(false)
  })
})
