'use strict'
// cs #503·AS: the parity reader's comparison core, no database.
const test = require('node:test')
const assert = require('node:assert')
const { mentionGaps, compareRows, columnDiff, normaliseValue, quoteIdent } = require('./course-parity.cjs')

const codes = ['cym_n_for_eng', 'cym_nv2_for_eng']

test('course codes are masked inside strings, arrays and json, longest-first safe', () => {
  assert.deepStrictEqual(
    normaliseValue({ k: ['cym_nv2_for_eng/S1', 'x'], cym_n_for_eng: 1 }, codes),
    { k: ['<course>/S1', 'x'], '<course>': 1 },
  )
})

test('identical rows in a different order, differing only in id/key, are the same', () => {
  const a = [{ id: 1, course_code: 'cym_n_for_eng', v: 'a' }, { id: 2, course_code: 'cym_n_for_eng', v: 'b' }]
  const b = [{ id: 9, course_code: 'cym_nv2_for_eng', v: 'b' }, { id: 8, course_code: 'cym_nv2_for_eng', v: 'a' }]
  const d = compareRows(a, b, { ignore: new Set(['id', 'course_code']), codes })
  assert.strictEqual(d.same, true)
})

test('a missing row and a duplicate are both reported (multiset, not set)', () => {
  const a = [{ v: 'a' }, { v: 'a' }, { v: 'b' }]
  const b = [{ v: 'a' }, { v: 'c' }]
  const d = compareRows(a, b)
  assert.strictEqual(d.same, false)
  assert.deepStrictEqual(d.onlyA.sort(), ['{"v":"a"}', '{"v":"b"}'])
  assert.deepStrictEqual(d.onlyB, ['{"v":"c"}'])
})

test('single-row diff names the column and skips ignored ones', () => {
  const diff = columnDiff({ status: 'released', updated_at: 1, p: 'free' }, { status: 'draft', updated_at: 2, p: 'free' }, { ignore: new Set(['updated_at']) })
  assert.deepStrictEqual(diff.map((d) => d.column), ['status'])
})

test('identifiers outside [a-z0-9_] are refused', () => {
  assert.throws(() => quoteIdent('x"; drop'))
  assert.strictEqual(quoteIdent('course_sectors'), '"course_sectors"')
})

test('a row naming the source course but not the clone is a gap; cym_n is not matched inside cym_nv2', () => {
  const m = mentionGaps([{ g: ['cym_n_for_eng'] }, { g: ['cym_n_for_eng', 'cym_nv2_for_eng'] }, { g: ['cym_nv2_for_eng'] }], ...codes)
  assert.strictEqual(m.aNotB.length, 1)
  assert.strictEqual(m.bNotA.length, 1)
  assert.strictEqual(m.mentionA, 2)
})
