/**
 * The spend guard's rules, each against a fake clock, a temp ledger and fake
 * provider-usage readers. No provider, no network, no DB.
 * Run: npx vitest run services/shared/tts-spend-guard.test.cjs
 */
import { describe, it, expect, beforeEach } from 'vitest'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { createSpendGuard, cycleStart, effectiveStopShare, repeatKey, noticeRoute } = require('./tts-spend-guard.cjs')

let dir
let clock
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spend-guard-'))
  clock = Date.parse('2026-09-26T10:00:00Z')
})
const budgets = (obj) => { const p = path.join(dir, 'budgets.json'); fs.writeFileSync(p, JSON.stringify(obj)); return p }
// These tests exercise the per-provider caps with spends past 50k, so they lift the
// TOTAL cap on their own store; it has its own file (tts-spend-total-cap.test.cjs).
const guard = (o = {}) => uncapped(createSpendGuard({
  ledgerPath: path.join(dir, 'ledger.jsonl'), budgetPath: o.budgetPath ?? null,
  now: () => clock, notify: o.notify || (() => {}), usageReaders: o.usageReaders || {},
  logger: { warn() {}, error() {} },
}))
function uncapped(g) { g.store.totalCapChars = Infinity; g.store.totalCeilingChars = Infinity; return g }
// Every call carries a ticket from a real (empty) clip-library lookup (job #677):
// the guard pays nobody who has not asked the library.
const lookedUp = async (voiceId, text) => (await require('./clip-library.cjs').lookupForRender({ text, language: 'hin', voiceId, voiceBound: true }, require('./clip-library.cjs').memoryClipLibrary([]))).ticket
const call = async (g, text, extra = {}) => {
  const ctx = { provider: 'cartesia', voiceId: 'cartesia_kriti', text, courseCode: 'eng_for_hin', job: 'test', ...extra }
  return g.beforeProviderCall({ ticket: await lookedUp(ctx.voiceId, ctx.text), ...ctx })
}
// The local mirror (job #430): an intent line ahead of each reservation, a call line after.
const ledger = () => fs.readFileSync(path.join(dir, 'ledger.jsonl'), 'utf8').trim().split('\n').map(JSON.parse).filter(e => e.kind === 'call')

describe('(a) ledger: every provider call is written down before it is made', () => {
  it('records provider, voice, chars, course, job and a text hash — never the text itself', async () => {
    const g = guard()
    await call(g, 'मैं ठीक हूँ')
    const [e] = ledger()
    expect(e).toMatchObject({ kind: 'call', provider: 'cartesia', voice: 'cartesia_kriti', chars: 'मैं ठीक हूँ'.length, course: 'eng_for_hin', job: 'test' })
    expect(e.text_hash).toMatch(/^[0-9a-f]{16}$/)
    expect(JSON.stringify(e)).not.toContain('ठीक')
  })

  it('an unwritable ledger refuses the render (fail closed)', async () => {
    // A ledger whose parent is a FILE cannot be created. (Not /proc: Node's
    // recursive mkdir spins forever there.)
    fs.writeFileSync(path.join(dir, 'a-file'), 'x')
    const g = createSpendGuard({ ledgerPath: path.join(dir, 'a-file', 'ledger.jsonl'), budgetPath: null, now: () => clock, notify() {}, logger: { warn() {}, error() {} } })
    await expect(call(g, 'hello')).rejects.toThrow(/LEDGER/)
  })
})

describe('(b) global budgets: daily cap and a stop share of the monthly pool', () => {
  it('refuses the call that would pass the daily cap, and a new UTC day starts afresh', async () => {
    const g = guard({ budgetPath: budgets({ providers: { cartesia: { dailyCapChars: 25, alertDailyChars: 1e9 } } }) })
    await call(g, 'a'.repeat(20))
    await expect(call(g, 'b'.repeat(10))).rejects.toThrow(/DAILY_CAP/)
    clock += 24 * 3600e3
    await expect(call(g, 'b'.repeat(10))).resolves.toBeTruthy()
  })

  it('is GLOBAL: two processes sharing one ledger see each other\'s spend', async () => {
    const b = budgets({ providers: { cartesia: { dailyCapChars: 25, alertDailyChars: 1e9 } } })
    const p1 = guard({ budgetPath: b }); const p2 = guard({ budgetPath: b })
    await call(p1, 'a'.repeat(20))
    await expect(call(p2, 'b'.repeat(10))).rejects.toThrow(/DAILY_CAP/)
  })

  it('stops at 50% of the pool by default — the #382 loop would have stopped near 4M, not 7.6M', async () => {
    const g = guard({ budgetPath: budgets({ providers: { cartesia: { monthlyPoolChars: 100, dailyCapChars: 1e9, alertDailyChars: 1e9, overageAllowed: false } } }) })
    await call(g, 'x'.repeat(45))
    await expect(call(g, 'y'.repeat(10))).rejects.toThrow(/POOL_SHARE.*stop is 50%/)
  })

  it('a raise counts only when dated, signed and explained; an expired raise falls back to 50%', () => {
    const now = Date.parse('2026-09-26T00:00:00Z')
    expect(effectiveStopShare({ stopAtShareOfPool: 0.5, raise: { share: 0.8 } }, now).share).toBe(0.5)
    expect(effectiveStopShare({ stopAtShareOfPool: 0.5, raise: { share: 0.8, by: 'Tom', why: 'Hindi render', until: '2026-10-01' } }, now).share).toBe(0.8)
    expect(effectiveStopShare({ stopAtShareOfPool: 0.5, raise: { share: 0.8, by: 'Tom', why: 'x', until: '2026-09-20' } }, now).share).toBe(0.5)
  })

  it('billing cycles honour the provider\'s reset day', () => {
    expect(new Date(cycleStart(Date.parse('2026-09-26T10:00Z'), 1)).toISOString()).toBe('2026-09-01T00:00:00.000Z')
    expect(new Date(cycleStart(Date.parse('2026-09-10T10:00Z'), 15)).toISOString()).toBe('2026-08-15T00:00:00.000Z')
  })

  it('an unreadable budget file refuses the render rather than rendering unbudgeted', async () => {
    const p = path.join(dir, 'broken.json'); fs.writeFileSync(p, '{ nope')
    await expect(call(guard({ budgetPath: p }), 'hello')).rejects.toThrow(/CONFIG/)
  })
})

describe('(c) idempotency: the same words, voice and provider are not bought over and over', () => {
  it('counts each native speed apart: 1.0, 0.8 and 0.9 pass, a 4th identical render at one speed trips (job #756)', async () => {
    const g = guard({ budgetPath: budgets({ repeat: { maxPerKey: 3, windowHours: 24 } }) })
    for (const speed of [undefined, 0.8, 0.9]) for (let i = 0; i < 3; i++) await call(g, 'her name', { speed })
    await expect(call(g, 'her name', { speed: 0.8 })).rejects.toThrow(/REPEAT.*3 times/)
    await expect(call(g, 'her name')).rejects.toThrow(/REPEAT.*3 times/)
    expect(repeatKey('cartesia', 'v', 'x', 1)).toBe(repeatKey('cartesia', 'v', 'x'))
  })

  it('the committed default allows 5 identical sends in 24h and refuses the 6th (Tom 2026-10-13, job #590)', async () => {
    const g = guard({ budgetPath: budgets({}) })
    for (let i = 0; i < 5; i++) await call(g, 'her name')
    await expect(call(g, 'her name')).rejects.toThrow(/REPEAT.*5 times/)
  })

  it('refuses the (maxPerKey+1)th send inside the window, whatever the caller thinks is missing', async () => {
    const g = guard({ budgetPath: budgets({ repeat: { maxPerKey: 3, windowHours: 24 } }) })
    for (let i = 0; i < 3; i++) await call(g, 'her name')
    await expect(call(g, 'Her name.')).rejects.toThrow(/REPEAT.*3 times/)
    await expect(call(g, 'her name', { voiceId: 'cartesia_rehan' })).resolves.toBeTruthy() // another voice is another clip
    clock += 25 * 3600e3
    await expect(call(g, 'her name')).resolves.toBeTruthy() // the window slid past
  })

  it('keys ignore case, spacing and punctuation but not voice or provider', () => {
    expect(repeatKey('cartesia', 'v', 'Her  name.')).toBe(repeatKey('cartesia', 'v', 'her name'))
    expect(repeatKey('cartesia', 'v', 'her name')).not.toBe(repeatKey('xai', 'v', 'her name'))
    // Tom 2026-10-13: a question mark makes a different recording, so it is a different line for the loop cap
    expect(repeatKey('cartesia', 'v', 'Onde era?')).not.toBe(repeatKey('cartesia', 'v', 'onde era'))
    expect(repeatKey('cartesia', 'v', 'Onde era?')).toBe(repeatKey('cartesia', 'v', 'onde era ?!'))
    expect(repeatKey('cartesia', 'v', '本当に？')).toBe(repeatKey('cartesia', 'v', '本当に?'))
  })
})

describe('(c2) Tom-signed repeat exemption: one job, named words, once each, nothing else looser', () => {
  const exemption = (o = {}) => ({ job: '#700', texts: ['her name'], by: 'Tom (explicit go in chat, 2026-09-29 00:44Z, via Watson)', why: 'finish the Italian audio', until: '2026-09-27T00:00:00Z', ...o })
  const capped = async (g) => { for (let i = 0; i < 5; i++) await call(g, 'her name') }
  it('lets the named job send the named words once past the cap, then refuses a second, and never opens the cap for anyone else or any other words', async () => {
    const g = guard({ budgetPath: budgets({ repeatExemptions: [exemption()] }) })
    await capped(g)
    await expect(call(g, 'her name', { job: 'other' })).rejects.toThrow(/REPEAT/)
    await expect(call(g, 'her name', { job: '#7000·I' })).rejects.toThrow(/REPEAT/)
    await expect(call(g, 'her name', { job: '#700·I' })).resolves.toBeTruthy()
    await expect(call(g, 'her name', { job: '#700·I' })).rejects.toThrow(/exempt call/)
    for (let i = 0; i < 5; i++) await call(g, 'his name')
    await expect(call(g, 'his name', { job: '#700·I' })).rejects.toThrow(/REPEAT/)
  })
  it('is ignored unless Tom signed it', async () => {
    const g = guard({ budgetPath: budgets({ repeatExemptions: [exemption({ by: 'an agent' })] }) })
    await capped(g)
    await expect(call(g, 'her name', { job: '#700·I' })).rejects.toThrow(/REPEAT/)
  })
})

describe('(e) provider-side check: the provider\'s own count against the ledger', () => {
  it('stops every render when the provider has billed far more than the ledger recorded, and the stop persists across processes', async () => {
    let used = 1_000_000
    const usageReaders = { cartesia: async () => ({ usedChars: used, limitChars: 8_000_000 }) }
    const g = guard({ usageReaders })
    await call(g, 'first')               // baseline taken
    used += 500_000                      // someone else spent 500k outside the door
    clock += 11 * 60e3                   // past the check interval
    await expect(call(g, 'second')).rejects.toThrow(/PROVIDER_DIVERGENCE/)
    await expect(call(guard(), 'third')).rejects.toThrow(/TRIPPED/)
  })

  it('stops when the provider itself reports usage past the stop share', async () => {
    const g = guard({ budgetPath: budgets({ providers: { cartesia: { overageAllowed: false } } }), usageReaders: { cartesia: async () => ({ usedChars: 7_600_000, limitChars: 8_000_000 }) } })
    await expect(call(g, 'anything')).rejects.toThrow(/PROVIDER_POOL/)
  })

  it('Cartesia overage (Tom 2026-10-07): past 8M there is NO stop, ledger or provider side, and Watson gets one notice', async () => {
    const sent = []
    const g = guard({ notify: (e) => sent.push(e), usageReaders: { cartesia: async () => ({ usedChars: 8_500_000, limitChars: 8_000_000 }) } })
    g.store.seed('cartesia', 8_000_100, clock - 2 * 86400e3)
    await expect(call(g, 'hello')).resolves.toBeTruthy()
    await expect(call(g, 'hello again')).resolves.toBeTruthy()
    expect(sent.filter(e => e.code === 'POOL_OVERAGE')).toHaveLength(1)
  })

  it('an unreadable usage endpoint warns and falls back to the ledger, it does not block', async () => {
    const warned = []
    const g = guard({ usageReaders: { cartesia: async () => { throw new Error('502') } }, notify: (e) => warned.push(e) })
    await expect(call(g, 'hello')).resolves.toBeTruthy()
    expect(warned.map(w => w.message).join(' ')).toMatch(/usage could not be read/)
  })
})

describe('(e2) a provider whose usage cannot be read is a known limit, said once per host', () => {
  it('Cartesia with no admin key: told once, not again in a new process or on a new day', async () => {
    const sent = []
    await call(guard({ notify: (e) => sent.push(e) }), 'one')
    await call(guard({ notify: (e) => sent.push(e) }), 'two')   // a fresh process on the same host
    clock += 2 * 86_400_000                                      // and days later
    await call(guard({ notify: (e) => sent.push(e) }), 'three')
    const told = sent.filter(s => s.provider === 'cartesia' && /usage/.test(s.key))
    expect(told.map(s => s.key)).toEqual(['usage-known-limit:cartesia'])
    expect(told[0].message).toMatch(/Known limit.*CARTESIA_ADMIN_API_KEY/)
  })

  it('Azure, and any provider with no reader: told once, naming what would switch the check on (job #521)', async () => {
    const sent = []
    for (const provider of ['azure', 'google']) {
      const extra = { provider, voiceId: `${provider}_v` }
      await call(guard({ notify: (e) => sent.push(e) }), 'one', extra)
      await call(guard({ notify: (e) => sent.push(e) }), 'two', extra)
      clock += 2 * 86_400_000
      await call(guard({ notify: (e) => sent.push(e) }), 'three', extra)
    }
    const told = sent.filter(s => /usage/.test(s.key))
    expect(told.map(s => s.key)).toEqual(['usage-known-limit:azure', 'usage-known-limit:google'])
    expect(told[0].message).toMatch(/Known limit.*Cost Management.*AZURE_CLIENT_SECRET/)
    expect(told[1].message).toMatch(/Known limit.*liveUsageReaders/)
  })
})

describe('(f) a human is told — once — when a guard trips or a line is crossed', () => {
  it('alerts on the trip, on the daily line and on 50% of the pool, each only once', async () => {
    const sent = []
    const g = guard({ notify: (e) => sent.push(e), budgetPath: budgets({ providers: { cartesia: { monthlyPoolChars: 100, dailyCapChars: 60, alertDailyChars: 10, raise: { stopAtShareOfPool: 0.9, by: 'Tom', why: 'alert lines below the stop', until: '2026-10-01' } } } }) })
    await call(g, 'x'.repeat(12))     // daily line
    await call(g, 'y'.repeat(40))     // 52% of pool
    await call(g, 'z')                // nothing new
    await expect(call(g, 'w'.repeat(20))).rejects.toThrow(/DAILY_CAP/)
    await expect(call(g, 'w'.repeat(20))).rejects.toThrow(/DAILY_CAP/)
    const kinds = sent.map(s => s.key.split(':')[0]).filter(k => !k.startsWith('usage-'))
    expect(kinds.filter(k => k === 'daily')).toHaveLength(1)
    expect(kinds.filter(k => k === 'pool')).toHaveLength(1)
    expect(kinds.filter(k => k === 'trip')).toHaveLength(1)
    // (#430 adds a "no usage reader" line and a limits-in-force line — not counted here.)
    expect(fs.readFileSync(path.join(dir, 'ledger.alerts.jsonl'), 'utf8').trim().split('\n').filter(l => !l.includes('"usage-') && !l.includes('"limits:'))).toHaveLength(3)
  })
})

describe('(f2) a pool stop is raised once per caller per cycle, not on every refused call (job #516)', () => {
  it('an editor saving phrase after phrase past the stop, across a service restart: one card, then one more only for a new caller or a new cycle', async () => {
    const sent = []
    const b = budgets({ providers: { cartesia: { monthlyPoolChars: 100, dailyCapChars: 1000, alertDailyChars: 1e9, stopAtShareOfPool: 0.5, overageAllowed: false } } })
    const phase8 = () => guard({ budgetPath: b, notify: (e) => sent.push(e) })
    const edit = (g, text, course = 'cat_for_eng') => call(g, text, { courseCode: course, job: null })
    let g = phase8()
    await edit(g, 'x'.repeat(50))                                             // reaches the stop
    await expect(edit(g, 'I need to know it')).rejects.toThrow(/POOL_SHARE/)
    clock += 30 * 60e3
    await expect(edit(g, "I don't need to know it")).rejects.toThrow(/POOL_SHARE/)
    g = phase8()                                                              // phase8 restarted
    clock += 30 * 60e3
    await expect(edit(g, 'you know what I want')).rejects.toThrow(/POOL_SHARE/)
    clock += 2 * 86_400_000                                                   // days later, same cycle
    await expect(edit(phase8(), 'another save')).rejects.toThrow(/POOL_SHARE/)
    const trips = () => sent.filter(s => s.code === 'POOL_SHARE')
    expect(trips()).toHaveLength(1)
    expect(trips()[0].message).toMatch(/Caller: cat_for_eng\. Said once/)

    await expect(edit(phase8(), 'a different course', 'spa_for_eng')).rejects.toThrow(/POOL_SHARE/)
    expect(trips()).toHaveLength(2)                                           // a new caller is news
  })
})

describe('(f3) a limits change is logged once per host, not on every restart (job #533)', () => {
  it('a restarted process with the same raise says nothing; a new raise is said', async () => {
    const sent = []
    const b = (share) => budgets({ providers: { cartesia: { monthlyPoolChars: 10 ** 6, dailyCapChars: 10 ** 6, raise: { stopAtShareOfPool: share, by: 'Tom', why: 'test', until: '2026-10-28' } } } })
    const limitCards = () => sent.filter(e => String(e.key).startsWith('limits:'))
    await call(guard({ notify: (e) => sent.push(e), budgetPath: b(1.25) }), 'hello')
    await call(guard({ notify: (e) => sent.push(e), budgetPath: b(1.25) }), 'hello again')
    expect(limitCards()).toHaveLength(1)
    await call(guard({ notify: (e) => sent.push(e), budgetPath: b(1.1) }), 'hello once more')
    expect(limitCards()).toHaveLength(2)
  })
})

describe('(f4) the combined cap falling back when its raise expires is a limits change (lane review #878)', () => {
  it('says so once when hold.raise lapses', async () => {
    const sent = []
    const b = budgets({ hold: { by: 'Tom', since: '2026-09-28', message: 'held', combinedDailyCapChars: 1000000, raise: { combinedDailyCapChars: 3000000, by: 'Watson for Tom', why: 'test', until: '2026-10-23T00:00:00Z' } }, providers: { cartesia: { monthlyPoolChars: 10 ** 9, dailyCapChars: 10 ** 7, alertDailyChars: 1e9 } } })
    const limitCards = () => sent.filter(e => String(e.key).startsWith('limits:'))
    const saved = clock
    try {
      clock = Date.parse('2026-10-22T12:00:00Z')
      const g = guard({ notify: (e) => sent.push(e), budgetPath: b })
      await call(g, 'before expiry')
      const before = limitCards().length
      clock = Date.parse('2026-10-23T00:00:01Z')
      await call(g, 'after expiry')
      expect(limitCards().length).toBe(before + 1)
    } finally { clock = saved }
  })
})

describe("(f5) who is told: Tom hears of money beyond a plan or usage past a limit, not of a colleague's raise (cs #559)", () => {
  const toTom = (sent) => sent.filter(e => noticeRoute(e, 'h').kind === 'needs-you')
  const KAI = "Kai (26 Dec 2026, relayed by Kai's Watson, cs #478, #479)"
  const el = { provider: 'elevenlabs', voiceId: 'elevenlabs_v' }
  const withRaise = (provider, raise, more = {}) => budgets({ ...more, providers: { [provider]: { raise: { by: KAI, why: 'three-course fill', until: '2026-10-05', ...raise } } } })

  it("Kai's raise within the prepaid plan, edited three times with a restart each: logged each time, Tom hears nothing, the raised cap still stops", async () => {
    const sent = []
    const start = (raise) => guard({ notify: (e) => sent.push(e), budgetPath: withRaise('elevenlabs', raise, { hold: { by: 'Tom', message: 'held', raise: { combinedDailyCapChars: 3e6, by: 'Tom', why: 'old', until: '2026-09-01' } } }) })
    await call(start({ monthlyPoolChars: 2e6, dailyCapChars: 640_000 }), 'one', el)
    await call(start({ monthlyPoolChars: 2e6, dailyCapChars: 900_000 }), 'two', el)
    const g = start({ monthlyPoolChars: 2e6, dailyCapChars: 900_000, until: '2026-10-08' })
    await call(g, 'three', el)
    expect(toTom(sent)).toEqual([])
    const logged = fs.readFileSync(path.join(dir, 'ledger.alerts.jsonl'), 'utf8').trim().split('\n').map(JSON.parse).filter(e => e.key.startsWith('limits:'))
    expect(logged).toHaveLength(3)
    expect(JSON.stringify(logged)).not.toMatch(/expired|IGNORED/)
    // Past the limit in force, which nobody has raised further: refused, and Tom is told.
    await expect(call(g, 'x'.repeat(900_001), el)).rejects.toThrow(/DAILY_CAP/)
    expect(toTom(sent).map(e => e.code)).toEqual(['DAILY_CAP'])
  })

  it('money beyond a prepaid plan is told once, however often the raise is reworded', async () => {
    const sent = []
    for (const [provider, raise] of [['cartesia', { monthlyPoolChars: 12e6 }], ['cartesia', { monthlyPoolChars: 12e6, why: 'reworded' }], ['azure', { dailyCapChars: 600_000 }]]) {
      await call(guard({ notify: (e) => sent.push(e), budgetPath: withRaise(provider, raise) }), `hello ${raise.why}`, { provider, voiceId: `${provider}_v` })
    }
    expect(toTom(sent).map(e => e.key.split('=')[0])).toEqual(['raise:providers.cartesia.monthlyPoolChars', 'raise:providers.azure.dailyCapChars'])
  })

  it('usage past an unraised limit is told; a raise by a name we do not know is told', async () => {
    const sent = []
    await expect(call(guard({ notify: (e) => sent.push(e) }), 'x'.repeat(200_001), el)).rejects.toThrow(/DAILY_CAP/)
    await call(guard({ notify: (e) => sent.push(e), budgetPath: withRaise('elevenlabs', { dailyCapChars: 300_000, by: 'render-agent' }) }), 'hi', el)
    expect(toTom(sent).map(e => e.key.split(':')[0])).toEqual(['trip', 'raise'])
  })
})

describe('(h) the standing hold: 1,000,000 chars a day across all providers (Tom 2026-09-28, jobs #569, #570)', () => {
  // The COMMITTED budget file, not a fixture: this is the rule as it ships.
  const shipped = path.join(__dirname, '..', '..', 'ops', 'tts-spend-budgets.json')
  // The standing hold is the baseline WITHOUT any temporary signed raise (hold.raise, the Cartesia dailyCapChars raise): a raise for a named job expires on its own date, and these tests must not depend on today's date.
  const committed = path.join(require('os').tmpdir(), `tts-baseline-hold-${process.pid}.json`)
  { const d = JSON.parse(fs.readFileSync(shipped, 'utf8')); delete d.hold.raise; if (d.providers.cartesia.raise) delete d.providers.cartesia.raise.dailyCapChars; fs.writeFileSync(committed, JSON.stringify(d)) }

  for (const provider of ['cartesia', 'azure', 'xai']) {
    it(`${provider}: a 1,000,001-char day is refused, naming Tom's go`, async () => {
      const g = guard({ budgetPath: committed })
      const err = await call(g, 'x'.repeat(1_000_001), { provider }).catch(e => e)
      expect(err.code).toBe('DAILY_CAP')
      expect(err.message).toMatch(/HELD: .*TOM'S EXPLICIT GO/)
    })
  }

  it('a small clip passes, and a day of them stops at exactly 1,000,000', async () => {
    const g = guard({ budgetPath: committed })
    await expect(call(g, 'Croeso i Voice Lab.')).resolves.toBeTruthy()
    await call(g, 'y'.repeat(1_000_000 - 'Croeso i Voice Lab.'.length))
    await expect(call(g, 'z')).rejects.toThrow(/DAILY_CAP.*HELD/)
  })

  it('the 1,000,000 is ONE figure across Cartesia + Azure, not 1,000,000 each', async () => {
    const g = guard({ budgetPath: committed })
    await call(g, 'c'.repeat(900_000), { provider: 'cartesia' })
    await expect(call(g, 'a'.repeat(100_000), { provider: 'azure', voiceId: 'azure_x' })).resolves.toBeTruthy()
    const err = await call(g, 'a', { provider: 'azure', voiceId: 'azure_x' }).catch(e => e)
    expect(err.code).toBe('DAILY_CAP')
    expect(err.message).toMatch(/across all TTS providers.*combined daily cap of 1000000.*TOM'S EXPLICIT GO/)
  })

  it('without a hold block the old signed-raise hint still stands', async () => {
    const g = guard({ budgetPath: budgets({ providers: { cartesia: { dailyCapChars: 25, alertDailyChars: 1e9 } } }) })
    await expect(call(g, 'a'.repeat(30))).rejects.toThrow(/Raise dailyCapChars only through a signed raise/)
  })
})

describe('(i) a retired provider is refused outright; ElevenLabs is available again (Tom 2026-10-27, r-2026-10-27-elevenlabs-is-available-again-kai-may)', () => {
  const committed = path.join(__dirname, '..', '..', 'ops', 'tts-spend-budgets.json')

  it('ElevenLabs: the committed file no longer retires it, and a call through the guard renders', async () => {
    const g = guard({ budgetPath: committed })
    await expect(call(g, 'a', { provider: 'elevenlabs', voiceId: 'el_x' })).resolves.toBeTruthy()
  })

  it('ElevenLabs keeps its spend caps: no retired flag, no zero cap, and the baseline daily cap still refuses a runaway', async () => {
    const f = JSON.parse(fs.readFileSync(committed, 'utf8'))
    expect(f.providers.elevenlabs.retired).toBeUndefined()
    expect(f.providers.elevenlabs.dailyCapChars).toBeUndefined()
    const g = guard({ budgetPath: committed })
    await expect(call(g, 'a'.repeat(250000), { provider: 'elevenlabs', voiceId: 'el_x' })).rejects.toBeTruthy()
  })

  it('a budget file that names a provider retired still refuses it (the mechanism stays)', async () => {
    const g = guard({ budgetPath: budgets({ providers: { elevenlabs: { retired: 'test retirement' } } }) })
    const err = await call(g, 'a', { provider: 'elevenlabs', voiceId: 'el_x' }).catch(e => e)
    expect(err.code).toBe('RETIRED')
    expect(fs.existsSync(path.join(dir, 'ledger.jsonl')) ? ledger() : []).toHaveLength(0)
  })

  it('other providers still render', async () => {
    const g = guard({ budgetPath: committed })
    await expect(call(g, 'Croeso.', { provider: 'azure', voiceId: 'azure_x' })).resolves.toBeTruthy()
  })
})

describe('(j) a job-scoped raise: Tom\'s go for ONE job above the cap starves nobody (Tom 2026-09-28, job #578)', () => {
  const held = (jobRaises) => budgets({
    hold: { by: 'Tom', since: '2026-09-26', combinedDailyCapChars: 100, message: 'held' },
    providers: { cartesia: { dailyCapChars: 100, alertDailyChars: 1e9 }, azure: { dailyCapChars: 100, alertDailyChars: 1e9 } },
    jobRaises,
  })
  const go = { job: '#578', extraDailyChars: 1000, by: 'Tom', why: 'render the held backlog in one go', until: '2026-09-26T23:59:59Z' }

  it('the raised job renders past the daily cap, from its own allowance', async () => {
    const g = guard({ budgetPath: held([go]) })
    await expect(call(g, 'a'.repeat(600), { job: 'phase8 /generate x (job #578)' })).resolves.toBeTruthy()
    await expect(call(g, 'b'.repeat(300), { provider: 'azure', voiceId: 'az', job: 'phase8 /generate y (job #578)' })).resolves.toBeTruthy()
    const err = await call(g, 'c'.repeat(200), { job: 'job #578' }).catch(e => e)
    expect(err.code).toBe('DAILY_CAP')
    expect(err.message).toMatch(/job #578 has spent 900 chars today .* allowance of 1000/)
  })

  it('every other caller keeps the whole ordinary cap, as though the raised job had spent nothing', async () => {
    const g = guard({ budgetPath: held([go]) })
    await call(g, 'a'.repeat(900), { job: 'job #578' })
    await expect(call(g, 'd'.repeat(90), { job: 'job #600' })).resolves.toBeTruthy()
    const err = await call(g, 'e'.repeat(20), { job: 'job #600' }).catch(e => e)
    expect(err.code).toBe('DAILY_CAP')
  })

  it('only that job: "#5780" is not "#578", and an expired or unsigned raise lifts nothing', async () => {
    const g = guard({ budgetPath: held([go]) })
    expect((await call(g, 'f'.repeat(150), { job: 'job #5780' }).catch(e => e)).code).toBe('DAILY_CAP')
    const expired = guard({ budgetPath: held([{ ...go, until: '2026-09-25T23:59:59Z' }]) })
    expect((await call(expired, 'g'.repeat(150), { job: 'job #578' }).catch(e => e)).code).toBe('DAILY_CAP')
    const unsigned = guard({ budgetPath: held([{ job: '#578', extraDailyChars: 1000, until: go.until }]) })
    expect((await call(unsigned, 'h'.repeat(150), { job: 'job #578' }).catch(e => e)).code).toBe('DAILY_CAP')
  })
})

describe("Tom's stop (job #676): one '*' trip stops every provider, and Tom is told once", () => {
  it('refuses every provider — including one nobody has named — with STOPPED_BY_TOM, one card per host per day', async () => {
    const sent = []
    const g = guard({ notify: (e) => sent.push(e) })
    g.store.trips.set('*', { code: 'TOM_STOP', message: 'test stop', at: '2026-09-28T23:44:00Z' })
    for (const provider of ['cartesia', 'azure', 'a-vendor-nobody-listed']) {
      await expect(call(g, 'ciao', { provider })).rejects.toMatchObject({ code: 'STOPPED_BY_TOM' })
    }
    await expect(call(guard({ notify: (e) => sent.push(e) }), 'ciao', { provider: 'azure' })).rejects.toThrow(/audio generation stopped by Tom/)
    expect(sent.filter(e => e.code === 'STOPPED_BY_TOM')).toHaveLength(1)
    g.store.trips.delete('*')   // lifting is deleting the one row
    await expect(call(g, 'ciao')).resolves.toMatchObject({ kind: 'call' })
  })
})

describe('daily alert fires once per host per real crossing, not per restart (job #695)', () => {
  it('a second guard on the same host (a restarted service) does not re-say a crossing', async () => {
    const said = []
    const bp = budgets({ providers: { cartesia: { alertDailyChars: 5 } } })
    const mk = () => guard({ budgetPath: bp, notify: (e) => { said.push(e.key) } })
    await call(mk(), 'x'.repeat(10))
    const first = said.filter(k => k.startsWith('daily:')).length
    expect(first).toBe(1)
    await call(mk(), 'y'.repeat(10))
    expect(said.filter(k => k.startsWith('daily:')).length).toBe(1)
  })
})
