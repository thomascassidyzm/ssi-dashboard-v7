'use strict'
const test = require('node:test')
const assert = require('node:assert')
const { judge, isJudged, sentence } = require('./missing-clip-census.cjs')
const seed = (n, total, gaps) => ({ seed: n, total, gaps, known: gaps.length, target1: 0, target2: 0 })

test('a hole up to the last recorded seed is a gap, even a whole seed; past it is backlog', () => {
  const r = judge([seed(1, 1, ['a']), seed(2, 10, ['b']), seed(3, 3, ['x', 'y', 'z'])], null)
  assert.deepEqual([r.gaps, r.backlog, r.upTo], [['a', 'b'], 3, 2])
})
test('only lines not told before are new, and a last seed that loses every clip is still a gap', () => {
  const r = judge([seed(1, 2, ['a', 'b'])], { gaps: ['a'], upTo: 1 })
  assert.deepEqual([r.fresh, r.backlog], [['b'], 0])
})
test('nothing new says nothing', () => {
  assert.equal(sentence([{ course: 'c', ...judge([seed(1, 9, ['a'])], { gaps: ['a'], upTo: 1 }) }], false), null)
})
test('a course nobody can reach is judged once it is nine tenths recorded', () => {
  const no = { reachable: false, seenBefore: false }
  assert.equal(isJudged(judge([seed(1, 10, ['a', 'b'])], null), no), false)
  assert.equal(isJudged(judge([seed(1, 10, ['a'])], null), no), true)
  assert.equal(isJudged(judge([seed(1, 10, ['a', 'b'])], null), { ...no, reachable: true }), true)
})
