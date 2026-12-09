'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { inventory, handler, COURSES } = require('./welsh-woven-audio-slots.cjs')

// Mock only: this test never opens a database connection. Simulate a server
// cap SMALLER than the requested page so incomplete inventories cannot pass.
function mockDb(rows) {
  const calls = []
  return { calls, from(table) {
    assert.equal(table, 'course_legos')
    let filtered = rows.slice()
    const q = {
      select() { return q },
      eq(k, v) { filtered = filtered.filter(r => r[k] === v); return q },
      gte(k, v) { filtered = filtered.filter(r => r[k] >= v); return q },
      lte(k, v) { filtered = filtered.filter(r => r[k] <= v); return q },
      order(k) { filtered.sort((a, b) => String(a[k]).localeCompare(String(b[k]))); return q },
      async range(start, end) { calls.push([start, end]); return { data: filtered.slice(start, start + 1), error: null } },
    }
    return q
  } }
}
const row = (course_code, seed_number, extra = {}) => ({ id: `${course_code}-${seed_number}`,
  course_code, seed_number, lego_index: 1, lego_id: `S${String(seed_number).padStart(4, '0')}L01`,
  known_text: 'North words', target_text: 'Welsh', status: 'draft', is_new: true,
  known_audio_id: null, presentation_audio_id: null, target1_audio_id: 'welsh1', target2_audio_id: 'welsh2', ...extra })

test('all statuses, inclusive bounds, independent course words and short-page continuation', async () => {
  const db = mockDb([row(COURSES[0], 1002), row(COURSES[0], 1003),
    row(COURSES[0], 1668, { status: 'released', known_audio_id: 'human' }), row(COURSES[0], 1669),
    row(COURSES[1], 1003, { known_text: 'South words', target2_audio_id: null }),
    row(COURSES[0], 314, { lego_id: 'S0314L04', known_text: 'quiet' })])
  const north = await inventory(db, COURSES[0])
  assert.equal(north.totals.legos, 2)
  assert.equal(north.totals.missing.known, 1)
  assert.equal(north.slots[1].known_audio_id, 'human')
  assert.equal(north.oldNorth[0].known_text, 'quiet')
  assert.deepEqual(north.missingWelsh, [])
  const south = await inventory(db, COURSES[1])
  assert.equal(south.slots[0].known_text, 'South words')
  assert.equal(south.missingWelsh.length, 1)
  assert.deepEqual(south.oldNorth, [])
  assert.ok(db.calls.some(([start]) => start === 2))
})

test('reject other courses without a query; propagate database errors, never a false empty census', async () => {
  await assert.rejects(inventory(null, 'fra_for_eng'), { status: 400 })
  const db = { from() { throw new Error('database unavailable') } }
  let status, body
  await handler(() => db)({ params: { courseCode: COURSES[0] } }, {
    status(n) { status = n; return this }, json(b) { body = b },
  })
  assert.equal(status, 500)
  assert.equal(body.error, 'database unavailable')
})
