// THE BOOTH'S PER-VOICE QUEUE CACHE (job #378, Aran 2026-10-14: the booth reloaded slowly after
// every tab return). Run with: node services/voice-engine/booth-queue-cache.test.cjs
//
//   - A repeat read inside the fresh window does not rebuild.
//   - Past it, the home screen (allowStale) is answered at once, marked not fresh, and a rebuild
//     starts behind it; a batch read (no allowStale) waits for a fresh build.
//   - A write for the voice, under any spelling it resolved to, marks the entry dirty; so does an
//     invalidation of its language. A dirty entry is never fresh, but the home screen and a
//     stale-tolerant batch read (cs #409·AO) are still answered from it at once.
'use strict'
const assert = require('assert')
const { createBoothQueueCache } = require('./booth-queue-cache.cjs')

;(async () => {
  let t = 0
  let builds = 0
  const cache = createBoothQueueCache({ freshMs: 1000, staleMs: 10_000, now: () => t })
  const build = async () => { builds += 1; return { n: builds, recordist: { voiceId: 'human_aran_cym_n', spellings: ['aran_cym_n'], language: 'cym' } } }

  let r = await cache.get('human_aran_cym_n', build)
  assert.deepStrictEqual([r.value.n, r.fresh, builds], [1, true, 1])
  t = 500
  r = await cache.get('human_aran_cym_n', build, { allowStale: true })
  assert.deepStrictEqual([r.value.n, r.fresh, builds], [1, true, 1], 'fresh window: no rebuild')

  t = 2000
  r = await cache.get('human_aran_cym_n', build, { allowStale: true })
  assert.deepStrictEqual([r.value.n, r.fresh], [1, false], 'stale is served at once to the home screen')
  await new Promise((ok) => setImmediate(ok))
  assert.strictEqual(builds, 2, 'and a rebuild starts behind it')
  r = await cache.get('human_aran_cym_n', build)
  assert.deepStrictEqual([r.value.n, r.fresh], [2, true])

  t = 4000
  r = await cache.get('human_aran_cym_n', build)
  assert.deepStrictEqual([r.value.n, r.fresh, builds], [3, true, 3], 'a batch read never takes stale')

  cache.invalidateVoice('aran_cym_n') // a take filed under another spelling of the same voice
  assert.strictEqual(cache.peekFresh('human_aran_cym_n'), null, 'a dirty entry is never fresh')
  r = await cache.get('human_aran_cym_n', build, { allowStale: true })
  assert.deepStrictEqual([r.value.n, r.fresh], [3, false], 'a write leaves the last value for a stale-tolerant read')
  await new Promise((ok) => setImmediate(ok))
  r = await cache.get('human_aran_cym_n', build)
  assert.deepStrictEqual([r.value.n, r.fresh, builds], [4, true, 4], 'and the rebuild behind it is fresh')

  cache.invalidateLanguage('eng')
  r = await cache.get('human_aran_cym_n', build)
  assert.strictEqual(r.value.n, 4, 'another language leaves it alone')
  cache.invalidateLanguage('cym')
  r = await cache.get('human_aran_cym_n', build)
  assert.strictEqual(r.value.n, 5, 'its own language drops it')

  // An invalidation landing mid-build (cs #409·AO): the build is kept but stored DIRTY — served
  // at once to a stale-tolerant read, never as fresh, and a fresh read never joins it.
  let release
  const slow = () => new Promise((ok) => { release = () => ok({ n: 'slow', recordist: { voiceId: 'v', language: 'cym' } }) })
  const pending = cache.get('v', slow)
  await new Promise((ok) => setImmediate(ok))
  cache.invalidateLanguage('cym') // another artist's take in the same language
  release()
  assert.strictEqual((await pending).value.n, 'slow')
  assert.strictEqual(cache.peekFresh('v'), null, 'a build overtaken by a write is never fresh')
  r = await cache.get('v', async () => ({ n: 'after', recordist: { voiceId: 'v', language: 'cym' } }), { allowStale: true })
  assert.deepStrictEqual([r.value.n, r.fresh], ['slow', false], 'but it is kept for a stale-tolerant read')
  let release2
  const slow2 = () => new Promise((ok) => { release2 = () => ok({ n: 'slow2', recordist: { voiceId: 'w', language: 'cym' } }) })
  const pending2 = cache.get('w', slow2)
  await new Promise((ok) => setImmediate(ok))
  cache.invalidateVoice('w')
  r = cache.get('w', async () => ({ n: 'own', recordist: { voiceId: 'w', language: 'cym' } }))
  release2()
  assert.strictEqual((await r).value.n, 'own', 'a fresh read is answered from a new build, never the overtaken one')
  assert.strictEqual((await pending2).value.n, 'slow2')

  // ONE BUILD OF A VOICE AT A TIME (cs #948): fresh reads that find the running build overtaken by a
  // take wait for it, then share one new build started after the take. They used to start one each.
  let started = 0
  let running = 0
  let most = 0
  const ends = []
  const counted = () => new Promise((ok) => {
    const n = ++started
    running += 1
    most = Math.max(most, running)
    ends.push(() => { running -= 1; ok({ n, recordist: { voiceId: 'x', language: 'eng' } }) })
  })
  const tick = () => new Promise((ok) => setImmediate(ok))
  const reads = [cache.get('x', counted)]
  await tick()
  for (let i = 0; i < 5; i += 1) { cache.invalidateVoice('x'); reads.push(cache.get('x', counted)); await tick() }
  assert.strictEqual(started, 1, 'nothing starts beside the overtaken build')
  ends[0](); await tick()
  assert.strictEqual(started, 2, 'then one new build')
  ends[1]()
  assert.deepStrictEqual((await Promise.all(reads)).map((x) => x.value.n), [1, 2, 2, 2, 2, 2], 'shared by all five')
  assert.deepStrictEqual([most, cache.running()], [1, 0])

  // The exception: a person never waits behind a background build, overtaken or not (cs #409·AO).
  let human = false
  const mixed = createBoothQueueCache({ inHuman: () => human })
  let endWarm
  const warm = mixed.get('y', () => new Promise((ok) => { endWarm = () => ok({ n: 'warm' }) }))
  await tick()
  mixed.invalidateVoice('y')
  human = true
  assert.strictEqual((await mixed.get('y', async () => ({ n: 'mine' }))).value.n, 'mine')
  endWarm(); await warm

  console.log('booth-queue-cache: all assertions passed')
})().catch((e) => { console.error(e); process.exit(1) })
