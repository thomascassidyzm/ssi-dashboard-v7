/**
 * recordist-queue-warm.test.cjs — a language's lines are read when somebody asks, never on a clock (cs #450).
 */

'use strict'

const test = require('node:test')
const assert = require('node:assert')
const {
  cachedLanguageLines,
  stopAllWarming,
  invalidateLanguageQueueCache,
  LANGUAGE_LINES_TTL_MS,
} = require('./recordist-queue-cache.cjs')

/** A counted read thunk standing in for buildLanguageLines. */
function counter() {
  const state = { calls: 0 }
  return [state, () => { state.calls += 1; return Promise.resolve({ n: state.calls }) }]
}

test('nothing is re-read until somebody asks again', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  t.after(() => stopAllWarming())
  const db = {}
  const [state, read] = counter()

  cachedLanguageLines(db, 'cym', null, read)
  t.mock.timers.tick(LANGUAGE_LINES_TTL_MS * 60)
  assert.strictEqual(state.calls, 1, 'an hour with nobody asking reads nothing')
  cachedLanguageLines(db, 'cym', null, read)
  assert.strictEqual(state.calls, 2)
})

test('an invalidation wins: the next read is fresh, not the held entry', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  t.after(() => stopAllWarming())
  const db = {}
  const [state, read] = counter()

  cachedLanguageLines(db, 'cym', null, read)
  const before = state.calls
  invalidateLanguageQueueCache('cym')
  cachedLanguageLines(db, 'cym', null, read)
  assert.strictEqual(state.calls, before + 1, 'a write is never served stale')
})
