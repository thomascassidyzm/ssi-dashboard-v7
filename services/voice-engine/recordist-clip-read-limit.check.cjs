// The shared limit on clip reads by id in recordist-queue.cjs (job #989). A plain node script: no database, client
// or network. It cuts the functions' source out of the file and runs it on an in-memory fake that counts reads in
// flight, twice: as written, and with the limit taken out (every batch sent at once, as before #989). Both must
// answer the same rows, order and errors; as written, never more than six reads may be in flight.
const fs = require('fs'), assert = require('assert')
const { AsyncLocalStorage } = require('async_hooks')
const human = new AsyncLocalStorage()
const path = require('path')
const load = (limited) => {
  const s = fs.readFileSync(path.join(__dirname, 'recordist-queue.cjs'), 'utf8')
  const fn = (n) => { const a = s.indexOf(`async function ${n}(`); return a < 0 ? '' : s.slice(a, s.indexOf('\n}\n', a) + 3) }
  const pa = s.indexOf('const CLIP_READS_AT_ONCE')
  assert(pa > 0)
  const places = limited ? s.slice(pa, s.indexOf('/**', pa)) + fn('readBatches')
    : 'const CLIP_READS_AT_ONCE = 6; const inClipReadPlace = (read) => read(); const readBatches = (batches, read) => Promise.all(batches.map(read))'
  const intro = s.slice(s.indexOf('    const introClips = new Map()'), s.indexOf('    // RUNNING ORDER, not seed number (job #587'))
  assert(intro.length > 100)
  return new Function('inHumanRequest', `${places}\n${['audioVoicesById', 'audioVoiceTextById', 'audioOriginsById', 'fetchClipVoices', 'clipVoicesById'].map(fn).join('\n')}
  async function introRead(db, all) { const ids = [...new Set(all.filter(Boolean))]; const chunks = []
    for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100))
    ${intro}; return introClips }
  return { audioVoicesById, audioVoiceTextById, audioOriginsById, fetchClipVoices, clipVoicesById, introRead, state: ${limited ? 'clipReads' : 'null'} }`)(() => human.getStore() === true)
}
const sleep = (ms) => new Promise((d) => setTimeout(d, ms))
const fake = (mode, ms = () => Math.random() * 12) => {
  const st = { fly: 0, max: 0, calls: 0 }
  const answer = (ids) => new Promise((res, rej) => {
    const k = st.calls++; st.fly++; st.max = Math.max(st.max, st.fly)
    const first = +ids[0].slice(1)
    setTimeout(() => {
      st.fly--
      if (mode === 'error' && [600, 1200, 1400].includes(first)) return res({ data: null, error: { message: 'boom ' + first } })
      if (mode === 'reject' && k === 7) return rej(new Error('socket'))
      res({ data: ids.filter((x) => +x.slice(1) % 7).reverse().map((id) => ({ id, voice_id: 'v' + id, text: 't' + id, origin: +id.slice(1) % 2 ? 'tts' : null, spliced_from: +id.slice(1) % 3 ? null : [1] })) })
    }, first === 600 ? 40 : ms())
  })
  st.db = { from: () => ({ select: () => ({ in: (_c, ids) => ({ then: (ok, no) => answer(ids).then(ok, no) }) }) }) }
  return st
}
// Every place is given back. clipVoicesById reads on after its first failure (as it always has), so allow it to finish.
const idle = async (L) => {
  const now = () => [L.state.people, L.state.background, L.state.peopleWaiting.length, L.state.backgroundWaiting.length]
  for (let i = 0; i < 300 && now().some(Boolean); i += 1) await sleep(10)
  assert.deepStrictEqual(now(), [0, 0, 0, 0])
}
const ids = (n) => Array.from({ length: n }, (_, i) => 'i' + i)
;(async () => {
  const O = load(false), N = load(true)
  const names = Object.keys(O).filter((k) => k !== 'state')
  for (const person of [false, true]) for (const n of names) for (const size of [0, 1, 250, 5950]) for (const mode of ['ok', 'error', 'reject']) {
    const list = n === 'clipVoicesById' ? ids(size) : ids(size).concat(size ? ['i0', null] : [])
    const run = (L) => human.run(person, async () => {
      const st = fake(mode); let r
      const show = (m) => JSON.stringify(n === 'clipVoicesById' ? [...m].sort() : [...m]) // its order was never fixed
      try { r = show(await L[n](st.db, list)) } catch (e) { r = 'ERR ' + e.message }
      await sleep(60); return { r, max: st.max }
    })
    const a = await run(O), b = await run(N)
    // clipVoicesById stops at its first failure to finish, so which batch it names was already down to timing
    if (n === 'clipVoicesById' && mode === 'error') assert.strictEqual(a.r.slice(0, 8), b.r.slice(0, 8)); else assert.strictEqual(b.r, a.r, `${n} ${size} ${mode}`)
    assert(b.max <= (person ? 6 : 4)); await idle(N)
    if (size === 5950) console.log(person ? 'person    ' : 'background', n, mode, '| same | in flight old', a.max, 'new', b.max, mode === 'ok' ? '' : '| ' + b.r)
  }
  for (const [label, L] of [['old', O], ['new', N]]) {
    const st = fake('ok')
    await Promise.all([...names.map((n) => human.run(false, () => L[n](st.db, ids(5950)))), ...names.map((n) => human.run(true, () => L[n](st.db, ids(5950))))])
    console.log('all six functions twice, together:', label, 'in flight', st.max); if (label === 'new') { assert(st.max <= 6); await idle(N) }
  }
  // Two large callers together, one of them failing: six at most in all, and each answers what it answers alone.
  for (const person of [false, true]) for (const mode of ['ok', 'error', 'reject']) await human.run(person, async () => {
    const answer = async (L, st, n, size) => { try { return JSON.stringify([...await L[n](st.db, ids(size))]) } catch (e) { return 'ERR ' + e.message } }
    const bad = fake(mode), good = fake('ok')
    let most = 0
    const watch = setInterval(() => { most = Math.max(most, bad.fly + good.fly) }, 1)
    const got = await Promise.all([answer(N, bad, 'audioVoicesById', 5950), answer(N, good, 'audioVoiceTextById', 5950)])
    clearInterval(watch)
    assert.deepStrictEqual(got, [await answer(O, fake(mode), 'audioVoicesById', 5950), await answer(O, fake('ok'), 'audioVoiceTextById', 5950)])
    assert(most <= (person ? 6 : 4)); await idle(N)
    const next = fake('ok') // the caller after a failure still runs
    assert.strictEqual(await answer(N, next, 'fetchClipVoices', 950), await answer(O, fake('ok'), 'fetchClipVoices', 950)); await idle(N)
    console.log('two large callers together,', person ? 'people,' : 'background,', 'first one', mode, '| in flight', most, '| both as alone, next caller runs')
  })
  // Turns: a short list that starts behind a long one of the same kind finishes long before it.
  for (const person of [false, true]) await human.run(person, async () => {
    const st = fake('ok', () => 10); let longDone = false
    const long = N.audioVoicesById(st.db, ids(20000)).then(() => { longDone = true })
    await sleep(15); const before = st.calls
    await N.audioVoicesById(st.db, ids(300))
    const others = st.calls - before - 3
    assert(!longDone); assert(others <= 18, `${others} reads of the long list went first`)
    console.log('short list behind a long one,', person ? 'people:' : 'background:', others, 'of its 200 reads went meanwhile'); await long; await idle(N)
  })
  const slow = fake('ok', () => 1500), quick = fake('ok', () => 5)
  const bg = human.run(false, () => N.audioVoicesById(slow.db, ids(900)))
  await sleep(20); const t = Date.now()
  await human.run(true, () => N.audioVoicesById(quick.db, ids(1000)))
  console.log('person finishes in', Date.now() - t, 'ms while background reads are stuck'); assert(Date.now() - t < 500)
  await bg; await idle(N)
  console.log('ALL SAME')
})().catch((e) => { console.error(e); process.exit(1) })
