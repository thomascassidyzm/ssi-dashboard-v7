// Run with: node ops/booth-refile/file-paced.test.cjs
'use strict'
const assert = require('assert')
const { stopReason } = require('./file-paced.cjs')
const ok = { readings: [1250, 1300], lastTakeAt: 1000, uploading: false, since: 2000, floorMB: 1200 }
assert.strictEqual(stopReason(ok), null)
assert.match(stopReason({ ...ok, readings: [1300, 1199] }), /under 1200/)
assert.match(stopReason({ ...ok, readings: [1300, null] }), /missing or stale/)
assert.match(stopReason({ ...ok, readings: [] }), /missing or stale/)
assert.match(stopReason({ ...ok, lastTakeAt: 2001 }), /arrived/)
assert.match(stopReason({ ...ok, lastTakeAt: 0 }), /cannot tell/)
assert.match(stopReason({ ...ok, uploading: true }), /uploading/)
