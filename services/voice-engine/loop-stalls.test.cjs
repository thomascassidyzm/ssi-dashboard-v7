// Run with: node services/voice-engine/loop-stalls.test.cjs
'use strict'
const assert = require('assert')
const { createLoopStalls } = require('./loop-stalls.cjs')

let t = 0
const s = createLoopStalls({ now: () => t })
const early = s.watch()
t = 100; s.tick()
t = 210; s.tick()
assert.deepStrictEqual(early(), { total: 0, max: 0 }, 'ordinary lateness is not a stall')
const a = s.watch()
t = 3810; s.tick() // 3.5 s late
const b = s.watch()
t = 5000 // frozen again, and the timer has not run yet when the request ends
assert.deepStrictEqual(b(), { total: 1090, max: 1090 }, 'a freeze that just ended is counted')
assert.deepStrictEqual(a(), { total: 4590, max: 3500 }, 'an older watch has both')
assert.deepStrictEqual(a(), { total: 4590, max: 3500 }, 'stopping twice changes nothing')
console.log('loop-stalls: all assertions passed')
