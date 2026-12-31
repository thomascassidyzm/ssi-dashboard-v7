// Run with: node services/voice-engine/booth-slow-alert.test.cjs
'use strict'
const assert = require('assert')
const { createBoothSlowAlert, REPEAT_MS } = require('./booth-slow-alert.cjs')

let t = 0
const sent = []
const a = createBoothSlowAlert({ now: () => t, notify: async (n) => { sent.push(n) } })
const take = (ms, voiceId = 'v') => a.onTake({ voiceId, ms, frozenMs: 3000, builds: 2 })
assert.strictEqual(take(30000), null, 'one slow take says nothing')
assert.strictEqual(take(5000), null)
assert.strictEqual(take(9000), null)
assert.strictEqual(take(9000, 'w'), null, 'voices are counted apart')
assert.match(take(12000), /SLOW for v: 3 of the last 4/)
assert.strictEqual(take(12000), null, 'said once')
t += REPEAT_MS
assert.strictEqual(take(12000), null, 'takes from hours ago do not count')
const build = (frozenMaxMs) => a.onBuild({ voiceId: 'v', frozenMaxMs })
for (const ms of [300, 1600, 300, 1700]) assert.strictEqual(build(ms), null)
assert.match(build(3500), /FREEZING the API: 3 of the last 5/)
assert.strictEqual(build(3500), null)
setTimeout(() => { assert.deepStrictEqual(sent.map((s) => s.relay), ['booth-slow', 'booth-slow']); console.log('booth-slow-alert: all assertions passed') }, 0)
