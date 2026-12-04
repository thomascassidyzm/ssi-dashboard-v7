// The drainer. These tests are the four failure shapes Tom named on 2026-09-03,
// written down so they cannot come back:
//   1. bytes captured, nothing on the server, no record anywhere
//   2. persisted but never resumed — a graveyard in IndexedDB
//   3. the screen says saved while the bytes are still in the browser
//   4. a 4xx take vanishing silently
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useRecordistQueue } from './useRecordistQueue.js'
import { createTakeStore, createMemoryBackend } from '@/services/takeStore.js'

// One shared memory shelf per test, injected in place of IndexedDB so the RULES
// are what is under test here. The real IndexedDB adapter is proved in a
// browser — the only place an IndexedDB adapter can honestly be proved.
let shelf
// Torn down after each test, so a queue left alive cannot fire a wake timer
// into the NEXT test's fetch mock or hold the one-tab lock over it.
const live = []
function queueOn(opts = {}) {
  const q = useRecordistQueue({ storeBackend: shelf, ...opts })
  live.push(q)
  return q
}

const blob = (n = 5000) => new Blob([new Uint8Array(n)], { type: 'audio/webm' })
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms))

beforeEach(() => {
  shelf = createMemoryBackend()
  localStorage.clear()
})
afterEach(() => { while (live.length) live.pop().teardown(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

function respond(sequence) {
  let i = 0
  const calls = []
  const fetchMock = vi.fn(async (url, init) => {
    calls.push({ url, init })
    const step = sequence[Math.min(i, sequence.length - 1)]
    i++
    if (typeof step === 'function') return step()
    return step
  })
  vi.stubGlobal('fetch', fetchMock)
  return { calls, fetchMock }
}
const ok = (audioId = 'aud-1') => ({ ok: true, status: 200, json: async () => ({ audioId, clipUrl: '/c.mp3' }) })
const fail = status => ({ ok: false, status, json: async () => ({ error: `boom ${status}` }) })
const netDown = () => { throw new TypeError('Failed to fetch') }

async function settle(q, until, limit = 60) {
  for (let i = 0; i < limit; i++) { if (until()) return true; await tick(20) }
  return until()
}

describe('the take is persisted before anything is uploaded', () => {
  it('writes the take to the shelf before the first fetch', async () => {
    const order = []
    vi.stubGlobal('fetch', vi.fn(async () => { order.push('fetch'); return ok() }))
    const spyPut = shelf.put.bind(shelf)
    shelf.put = async r => { order.push('shelf'); return spyPut(r) }
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', text: 'bore da', blob: blob() })
    await settle(q, () => order.includes('fetch'))
    expect(order[0]).toBe('shelf')
    expect(order).toContain('fetch')
  })

  it('the line reads UNSENT the instant it is captured, and only stops when the server confirms', async () => {
    respond([ok('aud-9')])
    const q = queueOn()
    await q.attach('v1')
    const p = q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    expect(q.isUnsent('L1')).toBe(true)      // truthful immediately
    expect(q.saved.has('L1')).toBe(false)
    await p
    await settle(q, () => q.saved.has('L1'))
    expect(q.saved.get('L1').audioId).toBe('aud-9')
    expect(q.isUnsent('L1')).toBe(false)
    expect(q.pendingCount.value).toBe(0)
  })
})

describe('there is no give-up point', () => {
  it('survives far more failures than the old three-strike queue and still holds the bytes', async () => {
    const { fetchMock } = respond([fail(502)])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob(4242) })
    await settle(q, () => fetchMock.mock.calls.length >= 1)
    for (let i = 0; i < 6; i++) { await q.drain(); await tick(5) }
    const rows = await shelf.getAll()
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('pending')
    expect(rows[0].blob.size).toBe(4242)     // the audio is STILL HERE
    expect(q.pendingCount.value).toBe(1)
    expect(q.isUnsent('L1')).toBe(true)
    expect(q.saved.has('L1')).toBe(false)    // and the screen has never said saved
  })

  it('recovers when the network comes back — the take that failed goes up next attempt', async () => {
    let up = false
    respond([() => (up ? ok('aud-late') : netDown())])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q, () => q.lastError.value !== null)
    expect((await shelf.getAll())).toHaveLength(1)
    up = true
    // the backoff for a first failure is ~1s; nudge it rather than wait
    const rows = await shelf.getAll(); rows[0].nextAttemptAt = 0; await shelf.put(rows[0])
    await q.drain()
    await settle(q, () => q.saved.has('L1'))
    expect(q.saved.get('L1').audioId).toBe('aud-late')
    expect(await shelf.getAll()).toHaveLength(0)
  })
})

describe('bytes are deleted only on a confirmed store, or on a refusal in words', () => {
  it('a 2xx with an audioId is the ONLY thing that clears the shelf', async () => {
    respond([ok('aud-1')])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q, () => q.saved.has('L1'))
    expect(await shelf.getAll()).toHaveLength(0)
  })

  it('a 4xx keeps the take on the device, marked refused, with the server\'s words', async () => {
    respond([fail(422)])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q, () => q.failed.has('L1'))
    expect(q.failed.get('L1')).toContain('boom 422')
    const rows = await shelf.getAll()
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('refused')
    expect(rows[0].blob).toBeTruthy()
    expect(q.refusedCount.value).toBe(1)
    expect(q.pendingCount.value).toBe(0)     // not pending — it will not be retried
  })

  it('does not retry a refused take for ever', async () => {
    const { fetchMock } = respond([fail(400)])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q, () => q.failed.has('L1'))
    const after = fetchMock.mock.calls.length
    await q.drain(); await q.drain(); await tick(10)
    expect(fetchMock.mock.calls.length).toBe(after)
  })

  it('lets the artist explicitly discard a refused take', async () => {
    respond([fail(415)])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q, () => q.failed.has('L1'))
    await q.discardRefused('L1')
    expect(await shelf.getAll()).toHaveLength(0)
    expect(q.failed.has('L1')).toBe(false)
  })
})

describe('resume — persisting without a resume is just a different graveyard', () => {
  it('picks up an unsent take left by a PREVIOUS session and sends it', async () => {
    // A session that ended with a take on the shelf and no server record.
    const previous = createTakeStore(shelf, { now: () => 1000 })
    await previous.put({ voiceId: 'v1', lineId: 'L7', text: 'nos da', blob: blob(3333) })
    expect(await shelf.getAll()).toHaveLength(1)

    respond([ok('aud-resumed')])
    const q = queueOn()                                // a brand new booth, next week
    await q.attach('v1')
    expect(q.carriedOverCount.value).toBe(1)           // and it says so out loud
    await settle(q, () => q.saved.has('L7'))
    expect(q.saved.get('L7').audioId).toBe('aud-resumed')
    expect(await shelf.getAll()).toHaveLength(0)
  })

  it('reports old unsent takes without deleting them', async () => {
    const old = createTakeStore(shelf, { now: () => Date.now() - 60 * 24 * 3600 * 1000 })
    await old.put({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    respond([fail(502)])
    const q = queueOn()
    await q.attach('v1')
    await settle(q, () => q.pendingCount.value === 1)
    expect(q.staleCount.value).toBe(1)
    expect(await shelf.getAll()).toHaveLength(1)
  })

  it('reset() clears the screen and never the shelf', async () => {
    respond([fail(502)])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q, () => q.pendingCount.value === 1)
    q.reset()
    await tick(20)
    expect(await shelf.getAll()).toHaveLength(1)
  })
})

describe('superseding a re-read', () => {
  it('a re-read replaces the unsent take of the same line', async () => {
    respond([fail(502)])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob(100) })
    await settle(q, () => q.pendingCount.value === 1)
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob(200) })
    const rows = await shelf.getAll()
    expect(rows).toHaveLength(1)
    expect(rows[0].blob.size).toBe(200)
  })

  it('a client-side silent take is reported without ever touching the shelf', async () => {
    respond([ok()])
    const q = queueOn()
    await q.attach('v1')
    q.markFailed('L5', 'That take came out silent — read it again.')
    expect(q.failed.get('L5')).toContain('silent')
    expect(await shelf.getAll()).toHaveLength(0)
  })
})

describe('two tabs', () => {
  it('only one tab drains the shelf at a time', async () => {
    const { fetchMock } = respond([
      () => new Promise(r => setTimeout(() => r(ok('aud-a')), 60)),
      ok('aud-b'),
    ])
    const a = queueOn()
    const b = queueOn()
    await a.attach('v1')
    await b.attach('v1')
    await a.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await tick(10)
    await b.drain()                    // the second tab must find the lock held
    await tick(10)
    expect(fetchMock.mock.calls.length).toBe(1)
  })
})

// A REFUSED TAKE IS A MARK OVER A LINE, NEVER A REASON TO READ IT AGAIN once
// the line has been read again. Aran, 2026-09-11: "35 takes the server would
// not accept … read those lines again" over a page saying "0 still to read".
describe('a refused take on a line since recorded is neither counted nor listed', () => {
  it('a refusal followed by an accepted take on the same line — banner count 0, no reason shown', async () => {
    respond([fail(422), ok('aud-2')])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q, () => q.failed.has('L1'))
    expect(q.refusedCount.value).toBe(1)
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q, () => q.saved.has('L1'))
    await q.reconcile()
    expect(q.refusedCount.value).toBe(0)
    expect(q.failed.has('L1')).toBe(false)
    // The shelf's own supersede rule has replaced the refused take with the
    // accepted one; the count would be 0 by that rule alone on THIS device.
    // The reload test below is the case that rule cannot reach.
    expect((await shelf.getAll()).filter(r => r.status === 'refused')).toHaveLength(0)
  })

  it('survives a reload — a refused take on the shelf is not listed when the server says the line is recorded', async () => {
    respond([fail(422)])
    const q1 = queueOn()
    await q1.attach('v1')
    await q1.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q1, () => q1.failed.has('L1'))
    q1.teardown()
    // Next session: the server's line list says L1 holds a confirmed take.
    const q2 = queueOn({ isLineRecorded: id => id === 'L1' })
    await q2.attach('v1')
    expect(q2.refusedCount.value).toBe(0)
    expect(q2.failed.has('L1')).toBe(false)
    // …and one it does NOT vouch for is still listed, with the server's words.
    const q3 = queueOn({ isLineRecorded: () => false })
    await q3.attach('v1')
    expect(q3.refusedCount.value).toBe(1)
    expect(q3.failed.get('L1')).toContain('boom 422')
  })
})

describe('a take still waiting on the device can be played back (Aran, 2026-10-15)', () => {
  it('unsentBlob hands back the bytes while the upload is not done, and nothing once it is', async () => {
    let land
    vi.stubGlobal('fetch', vi.fn(() => new Promise(r => { land = r })))
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', text: 'bore da', blob: blob(4321) })
    await settle(q, () => q.isUnsent('L1'))
    expect((await q.unsentBlob('L1')).size).toBe(4321)
    expect(await q.unsentBlob('L2')).toBe(null)
    land(ok())
    await settle(q, () => !q.isUnsent('L1'))
    expect(await q.unsentBlob('L1')).toBe(null)
    q.teardown()
  })
})

// ADVANCE TELEMETRY (Aran, 2026-10-26, job #99): how the line moved on rides on
// the take's own upload, so the server's [BoothTake] line can say auto or tap.
describe('the take carries how its line moved on', () => {
  it('appends advanceBy / advanceGapMs / thrSpeech / thrQuiet to the upload form', async () => {
    const { calls } = respond([ok()])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob(), advance: { by: 'auto', gapMs: 1253, thrSpeech: -41.6, thrQuiet: -45.2 } })
    await settle(q, () => calls.length >= 1)
    const form = calls[0].init.body
    expect(form.get('advanceBy')).toBe('auto')
    expect(form.get('advanceGapMs')).toBe('1253')
    expect(form.get('thrSpeech')).toBe('-41.6')
    expect(form.get('thrQuiet')).toBe('-45.2')
  })

  it('a take without it uploads exactly as before', async () => {
    const { calls } = respond([ok()])
    const q = queueOn()
    await q.attach('v1')
    await q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob() })
    await settle(q, () => calls.length >= 1)
    expect(calls[0].init.body.has('advanceBy')).toBe(false)
  })
})


describe('applied microphone provenance (#953)', () => {
  it('keeps the complete capture snapshot through persistence and upload, beyond the old 300-char cap', async () => {
    const { calls } = respond([ok()])
    const q = queueOn()
    await q.attach('v1')
    const capture = { label: 'NEOM USB', settings: { deviceId: 'neom', sampleRate: 48000, channelCount: 1, echoCancellation: false, latency: 0.02 } }
    const expected = JSON.parse(JSON.stringify(capture))
    const pending = q.queueTake({ voiceId: 'v1', lineId: 'L1', blob: blob(), micLabel: 'NEOM USB · capture:pro · class:plugged_in · ' + 'x'.repeat(300), capture })
    capture.label = 'Internal Mic'
    capture.settings.deviceId = 'internal'
    await pending
    await settle(q, () => calls.length > 0)
    const device = calls[0].init.body.get('device')
    expect(device).toContain('class:plugged_in')
    expect(JSON.parse(device.split(' · track:')[1])).toEqual(expected)
  })
})
