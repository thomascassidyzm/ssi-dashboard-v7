'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { judge, isWorkRequest } = require('./work-stamp.cjs')
const route = '/api/recording/enhancement/batch/next'
test('enhancement uploads hold a deploy; dry previews do not', () => {
  assert.equal(isWorkRequest('POST', route, {}), true)
  assert.equal(isWorkRequest('POST', route, { dryRun: true }), false)
})
test('nightly waits for foreground work and live uploads, but not its own completed take', () => {
  const now = Date.now(), recent = new Date(now - 1000).toISOString()
  const input = { now, holds: [], alive: () => true, stamps: [{ pid: 1, inFlight: 0, lastRoute: route, lastWorkEnd: recent, lastForegroundEnd: null }] }
  assert.equal(judge(input).busy, true)
  assert.equal(judge({ ...input, foregroundOnly: true }).busy, false)
  input.stamps[0].inFlight = 1
  assert.equal(judge({ ...input, foregroundOnly: true }).busy, true)
  input.stamps[0].inFlight = 0; input.stamps[0].lastForegroundEnd = recent
  assert.equal(judge({ ...input, foregroundOnly: true }).busy, true)
})
