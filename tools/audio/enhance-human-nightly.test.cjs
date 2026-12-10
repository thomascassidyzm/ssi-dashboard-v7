'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { main } = require('./enhance-human-nightly.cjs')

const pending = { createdAt: 'today', done: 250, held: 306, left: 17002 }
test('remote inference bypasses Watson foreground work but respects holds and deploy draining', () => {
  const { placementBusy } = require('./enhance-human-nightly.cjs')
  assert.equal(placementBusy('holmes', { busy: true, holdActive: false }, null), false)
  assert.equal(placementBusy('camberley', { busy: true, holdActive: true }, null), true)
  assert.equal(placementBusy('holmes', { busy: false, holdActive: false }, { since: 'now' }), true)
  assert.equal(placementBusy(undefined, { busy: true, holdActive: false }, null), true)
})
test('the nightly waits through capacity deferrals then resumes without exiting as failed', async () => {
  const responses = [pending,
    { ...pending, deferred: true, paused: 'Background enhancement yielded: ram reserve below 3 GiB' },
    { ...pending, deferred: true, paused: 'ram-headroom' },
    { ...pending, done: 251, left: 17001 },
    { ...pending, left: 0 }]
  const routes = [], waits = []
  await main([], {
    request: async (_method, route) => { routes.push(route); assert.ok(responses.length); return responses.shift() },
    inWindow: () => true, foregroundBusy: () => false,
    wait: async ms => { waits.push(ms) },
  })
  assert.deepEqual(routes, ['/batch/plan', '/batch/next', '/batch/next', '/batch/next', '/batch/next'])
  assert.deepEqual(waits, [60_000, 60_000, 1000])
})

test('a capacity wait reaching 05:15 ends normally, leaving pending work for the next night', async () => {
  let open = true
  const routes = []
  await main([], {
    request: async (_method, route) => { routes.push(route); return { ...pending, deferred: true } },
    inWindow: () => open, foregroundBusy: () => false,
    wait: async ms => { assert.equal(ms, 60_000); open = false },
  })
  assert.deepEqual(routes, ['/batch/plan', '/batch/next'])
})

test('unrelated API failures still fail the runner rather than posing as capacity waits', async () => {
  await assert.rejects(main([], {
    request: async (_method, route) => {
      if (route === '/batch/plan') return pending
      throw new Error('inference failed')
    },
    inWindow: () => true, foregroundBusy: () => false,
    wait: async () => assert.fail('must not retry an unrelated failure'),
  }), /inference failed/)
})
