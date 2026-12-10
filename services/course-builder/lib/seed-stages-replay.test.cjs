/**
 * Link 5e (cs #895·AT): an unchanged seed that built only on a retry replays from cache with no model call,
 * still passing the jury and the write gate; a changed input re-runs the work.
 * Run: npx vitest run services/course-builder/lib/seed-stages-replay.test.cjs
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
const fs = require('fs'), os = require('os'), path = require('path')
process.env.POPTY_STAGE_CACHE = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-cache-'))
const S = require('./seed-stages.cjs')

const seed = { seed_number: 5, known_text: 'I want coffee', target_text: 'voglio un caffè' }
const answer = (n) => '```json\n' + JSON.stringify({ legos: [{ idx: 1, type: 'A', known: 'I want', target: `voglio${n}` }] }) + '\n```'
let posts, calls, errorText
beforeEach(() => {
  posts = []; calls = 0; errorText = 0
  // The write gate refuses the first answer with error text that is different every time (the defect's trigger).
  global.fetch = vi.fn(async (url, o) => {
    const body = JSON.parse(o.body); posts.push(body)
    const ok = body.legos[0].target !== 'voglio0'
    return { status: ok ? 200 : 400, text: async () => JSON.stringify(ok ? { ok: true } : { errors: [`refused #${++errorText}`] }) }
  })
})
const chat = async (prompt) => answer(/refused/.test(prompt) ? 1 : 0) + (calls++, '')
const jury = vi.fn(async () => ({ ok: true }))
const opts = () => ({ chat, hooks: { jury, version: 'v-test' } })

describe('buildSeed replay', () => {
  it('replays a retried seed with zero model calls and still validates', async () => {
    const a = await S.buildSeed('eng_test_for_ita', seed, [], opts())
    expect(a.status).toBe('built'); expect(a.attempts).toBe(2); expect(calls).toBe(2)
    const juryBefore = jury.mock.calls.length, postsBefore = posts.length
    const b = await S.buildSeed('eng_test_for_ita', seed, [], opts())
    expect(b.status).toBe('built'); expect(b.replayed).toBe(true); expect(calls).toBe(2)
    expect(b.keys[0]).toBe(a.keys[0])
    expect(jury.mock.calls.length).toBe(juryBefore + 1) // jury still asked (its own cache makes it free)
    expect(posts.length).toBe(postsBefore + 1)
    expect(posts.at(-1).legos).toEqual(posts[postsBefore - 1].legos) // same accepted body re-submitted
  })
  it('a changed input (seed text or inventory) does not replay', async () => {
    const c = await S.buildSeed('eng_test_for_ita', { ...seed, known_text: 'I want a coffee' }, [], opts())
    expect(c.replayed).toBeUndefined(); expect(c.trail[0].hit).toBe(false)
    const n = calls
    const d = await S.buildSeed('eng_test_for_ita', seed, [{ known_text: 'want', target_text: 'voglio' }], opts())
    expect(d.replayed).toBeUndefined(); expect(calls).toBeGreaterThan(n)
  })
  it('a replayed answer the gate now refuses falls back to the full loop', async () => {
    await S.buildSeed('eng_test_for_ita', { ...seed, seed_number: 6 }, [], opts())
    global.fetch = vi.fn(async (u, o) => { posts.push(JSON.parse(o.body)); return { status: posts.length > 1 ? 200 : 400, text: async () => '{"errors":["now refused"]}' } })
    posts = []
    const e = await S.buildSeed('eng_test_for_ita', { ...seed, seed_number: 6 }, [], opts())
    expect(e.status).toBe('built'); expect(e.replayed).toBeUndefined(); expect(e.trail[0].attempt).toBe('replay')
  })
})

describe('buildSeed refresh', () => {
  it('re-asks every attempt, not only the first', async () => {
    global.fetch = vi.fn(async () => ({ status: 400, text: async () => '{"errors":["always refused"]}' }))
    const s7 = { ...seed, seed_number: 7 }
    await S.buildSeed('eng_test_for_ita', s7, [], opts())
    const n = calls
    const r = await S.buildSeed('eng_test_for_ita', s7, [], { ...opts(), refresh: true })
    expect(r.status).toBe('failed'); expect(calls - n).toBe(3); expect(r.hits).toBe(0)
  })
})
