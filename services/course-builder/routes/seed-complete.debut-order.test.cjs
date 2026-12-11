// The seed-complete route must write every LEGO through writeLegoWithPractice, with its phrase upsert INSIDE the
// helper's writePhrases callback, so the ordering lib/debut-write-order.test.cjs proves is the ordering the route runs
// (link 5e, ita S0004L01). A structural pin: the route is too large to drive end to end offline, and the helper's
// failure states are covered behaviourally there.
import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

const src = fs.readFileSync(path.join(__dirname, 'seed-complete.cjs'), 'utf8')
const loopStart = src.indexOf('const priorIsNew = new Map();')
const loopEnd = src.indexOf('// REPLACE-MODE PRUNE', loopStart)
const loop = src.slice(loopStart, loopEnd)

describe('seed-complete LEGO write order', () => {
  it('imports the helper and reads prior debut flags in replace mode only', () => {
    expect(src).toMatch(/require\('\.\.\/lib\/debut-write-order\.cjs'\)/)
    expect(loopStart).toBeGreaterThan(0)
    expect(loop).toMatch(/if \(replaceMode\) \{\s*const \{ data: priorLegos/)
  })
  it('no direct course_legos upsert remains in the per-LEGO loop', () => {
    expect(loop).not.toMatch(/from\('course_legos'\)\s*\.upsert/)
  })
  it('the phrase upsert runs inside the legoWrite callback, and a duplicate also goes through the helper', () => {
    const cb = loop.indexOf('await legoWrite(async () => {\n        if (allPhraseRows.length > 0)')
    const up = loop.indexOf(".from('course_practice_phrases')\n            .upsert(allPhraseRows")
    const close = loop.indexOf('        });\n', up)
    expect(cb).toBeGreaterThan(0)
    expect(up).toBeGreaterThan(cb)
    expect(close).toBeGreaterThan(up)
    expect(loop).toMatch(/if \(isDuplicate\) \{\s*await legoWrite\(async \(\) => \{\}\)/)
  })
  it('a helper error is not swallowed: no catch sits between the helper call and the route handler', () => {
    expect(loop).not.toMatch(/catch\s*\(/)
  })
})
