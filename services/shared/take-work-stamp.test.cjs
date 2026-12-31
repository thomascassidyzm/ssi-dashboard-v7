'use strict'
// Both doors that save a person's take must hold a deploy restart, and neither may be refused while one is waiting.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { EventEmitter } = require('events')
const { middleware, drainState, markDraining } = require('./work-stamp.cjs')

const DOORS = { booth: '/api/recording/voice/human_x/take', 'older course recording page': '/api/production/abc_for_eng/recording/upload' }

function post (mw, url) {
  const res = Object.assign(new EventEmitter(), { statusCode: 200, set () {}, status (c) { this.statusCode = c; return this }, json () { return this } })
  let admitted = false
  mw({ method: 'POST', originalUrl: url, headers: {}, body: { audioData: 'x' } }, res, () => { admitted = true })
  return { admitted, finish: () => res.emit('finish') }
}

for (const [name, url] of Object.entries(DOORS)) {
  test(`${name}: a take holds the restart while it uploads and for the quiet window after`, (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'take-stamp-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const take = post(middleware('u', { dir }), url)
    assert.equal(take.admitted, true)
    assert.match(drainState({ dir }).reasons.join(), /1 render\/apply\/take request\(s\) in flight/)
    take.finish()
    assert.equal(drainState({ dir }).busy, true)
    assert.equal(drainState({ dir, now: Date.now() + 6 * 60 * 1000 }).busy, false)
  })

  test(`${name}: a take is never refused while a deploy waits, and the session still holds it`, (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'take-stamp-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    markDraining({ dir, now: Date.now() - 60 * 1000 })
    const mw = middleware('u', { dir })
    assert.equal(post(mw, '/api/audio/render').admitted, false)
    const take = post(mw, url)
    assert.equal(take.admitted, true)
    take.finish()
    assert.match(drainState({ dir }).reasons.join(), /booth take uploaded/)
  })
}
