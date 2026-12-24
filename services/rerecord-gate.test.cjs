/**
 * NO RE-RECORD GRANT (Tom 2026-12-09: "lose the notion of a grant - we need to be more flexible here"): the TTS door
 * lets a render that replaces a working clip through and LOGS it; new audio is not logged. Human takes stay refused.
 * No network, no DB. Run: npx vitest run services/rerecord-gate.test.cjs
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
const fs = require('fs')
const os = require('os')
const path = require('path')
const clipLib = require('./shared/clip-library.cjs')
const castGate = require('./shared/voice-cast-gate.cjs')
const guardMod = require('./shared/tts-spend-guard.cjs')
const gate = require('./shared/rerecord-gate.cjs')
const { renderClip } = require('./shared/audio-render-entry.cjs')

const LAYLA = 'azure_ar-LB-LaylaNeural'
const HUDA = '002622d8-19d0-4567-a16a-f99c7397c062'
const HUDA_ID = `cartesia_${HUDA}`
const COURSE = 'ara_lb_for_eng'
const WORDS = 'كيفك'
let dir, restore = null

/** A course_audio row as both the library and the gate see it. */
const row = (o) => ({ id: o.id, course_code: o.course || COURSE, role: o.role || 'target1', text: o.text || WORDS, text_normalized: o.text || WORDS,
  language: 'ara', voice_id: o.voice || LAYLA, s3_key: `mastered/${o.id}.mp3`, origin: 'tts', veracity_pass: true, file_size_bytes: o.bytes ?? 24000, linked: !!o.linked })
const permit = (o = {}) => ({ id: 7, course_code: COURSE, roles: null, by: 'Tom (in chat)', why: 'yes, re-record the Lebanese target clips',
  at: new Date(Date.now() - 3600e3).toISOString(), until: new Date(Date.now() + 86400e3).toISOString(), max_clips: null, revoked_at: null, ...o })

/** tts-service with the provider stubbed so we can COUNT what would be paid; `clips` feed the library AND the gate. */
function door(clips = [], permissions = []) {
  clipLib.useClipLibrary(clipLib.memoryClipLibrary([]))   // the library answers nothing: every request reaches the render decision
  castGate.useCastRows(null)
  const store = gate.memoryRerecordStore({ clips, permissions })
  gate.useRerecordStore(store)
  const nodeFetch = require('node-fetch')
  const mod = require.cache[require.resolve('node-fetch')]
  const original = mod.exports
  const paid = []
  const stub = async (url, opts) => {
    paid.push(JSON.parse(opts.body).transcript)
    const bytes = Buffer.alloc(8192, 1)
    return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) }
  }
  Object.keys(nodeFetch).forEach(k => { stub[k] = nodeFetch[k] })
  mod.exports = stub
  delete require.cache[require.resolve('./tts-service.cjs')]
  const svc = require('./tts-service.cjs')
  restore = () => { mod.exports = original; delete require.cache[require.resolve('./tts-service.cjs')] }
  return { svc, paid, store }
}
const cfg = (d = {}) => ({ apiKey: 'k', voiceId: HUDA, locale: 'ar-LB', door: { courseCode: COURSE, language: 'ara', voiceBound: true, ...d } })

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rerecord-gate-'))
  const budgetPath = path.join(dir, 'budgets.json')
  fs.writeFileSync(budgetPath, JSON.stringify({}))
  guardMod.useSpendGuard(guardMod.createSpendGuard({ ledgerPath: path.join(dir, 'ledger.jsonl'), budgetPath, notify() {}, logger: { warn() {}, error() {} } }))
})
afterEach(() => { if (restore) restore(); restore = null; castGate.useCastRows(null); clipLib.useClipLibrary(null); guardMod.useSpendGuard(null); gate.useRerecordStore(null) })

describe('a re-record needs no grant, and is logged', () => {
  it('a regenerate replacing a working clip of the same words renders once and is logged as permitted', async () => {
    const id = '11111111-1111-4111-8111-111111111111'
    const { svc, paid, store } = door([row({ id })])
    await svc.speak(WORDS, 'cartesia', cfg({ replacing: [`mastered/${id}.mp3`] }), 1)
    expect(paid).toEqual([WORDS])
    expect(store.logged).toMatchObject([{ kind: 'permitted', permission_id: null, course_code: COURSE, role: 'target1', replaced_audio_ids: [id] }])
  })

  it('a dry run passes, pays nothing and logs nothing', async () => {
    const { svc, paid, store } = door([row({ id: 'a1' })])
    await svc.speak(WORDS, 'cartesia', cfg({ replacing: ['mastered/a1.mp3'], dryRun: true }), 1)
    expect(paid).toEqual([])
    expect(store.logged).toEqual([])
  })

  it('a log that cannot be written never blocks the render', async () => {
    const store = { ...gate.memoryRerecordStore({ clips: [row({ id: 'a1' })] }), log: async () => { throw new Error('db away') } }
    await expect(gate.assertMayRerecord({ text: WORDS, language: 'ara', courseCode: COURSE, replacing: ['mastered/a1.mp3'] }, store)).resolves.toMatchObject({ by: 'open' })
  })

  it('a replacing render that names no course is still refused', async () => {
    await expect(gate.assertMayRerecord({ text: WORDS, replacing: ['mastered/a1.mp3'] }, gate.memoryRerecordStore())).rejects.toMatchObject({ code: 'RERECORD_NOT_PERMITTED' })
  })
})

describe('new audio is unaffected', () => {
  it('filling an empty slot (nothing replaced) renders', async () => {
    const { svc, paid } = door([])
    await svc.speak(WORDS, 'cartesia', cfg(), 1)
    expect(paid).toEqual([WORDS])
  })

  it('edited words: the replaced clip speaks other words, so this is new audio', async () => {
    const { svc, paid } = door([row({ id: 'a1', text: 'old words' })])
    await svc.speak(WORDS, 'cartesia', cfg({ replacing: ['mastered/a1.mp3'] }), 1)
    expect(paid).toEqual([WORDS])
  })

  it('a clip still linked in its slot is current even when the spoken words differ from its label (gender expansion, overrides)', async () => {
    const { svc, paid, store } = door([row({ id: 'a1', text: 'كيفك (m)', linked: true })])
    await svc.speak(WORDS, 'cartesia', cfg({ replacing: ['mastered/a1.mp3'] }), 1)
    expect(paid).toEqual([WORDS])
    expect(store.logged).toMatchObject([{ kind: 'permitted', replaced_audio_ids: ['a1'] }])
  })

  it('a dead stub (<2000 bytes) is not a working clip', async () => {
    const { svc, paid } = door([row({ id: 'a1', bytes: 44 })])
    await svc.speak(WORDS, 'cartesia', cfg({ replacing: ['mastered/a1.mp3'] }), 1)
    expect(paid).toEqual([WORDS])
  })
})

describe('the render route (/api/audio/render)', () => {
  const deps = (svc, clip) => ({
    resolve: async () => ({ language: 'ara', voiceId: HUDA_ID, provider: 'cartesia', providerConfig: cfg() }),
    link: async () => null,
    speak: (t, p, c, n) => svc.speak(t, p, c, n),
    loadClip: async () => clip,
    replace: async (a) => ({ audioId: a.replaceAudioId, s3Key: 'mastered/NEW.mp3', durationMs: 900, revision: 2 }),
    store: async () => ({ audioId: 'new', s3Key: 'k', durationMs: 1 }),
  })
  const ask = (o = {}) => ({ courseCode: COURSE, role: 'target1', text: WORDS, purpose: 'test', requestedBy: 'tester', ...o })

  it('an INDIVIDUAL named re-record passes without permission (Tom 2026-10-16)', async () => {
    const clip = row({ id: 'a1' })
    const { svc, paid } = door([clip])
    const out = await renderClip(ask({ replaceAudioId: 'a1', spokenText: 'كيفَك' }), deps(svc, clip))
    expect(out.source).toBe('rendered')
    expect(paid).toEqual(['كيفَك'])
  })

  it('a re-voice — the same words already in this course role in another voice — renders and is logged', async () => {
    const { svc, paid, store } = door([row({ id: 'a1', voice: LAYLA })])
    expect((await renderClip(ask(), deps(svc, null))).source).toBe('rendered')
    expect(paid).toEqual([WORDS])
    expect(store.logged).toMatchObject([{ kind: 'permitted', replaced_audio_ids: ['a1'] }])
  })

  it('a human take is refused before anything is paid, even when its origin is mislabelled tts', async () => {
    for (const clip of [{ ...row({ id: 'a1' }), origin: 'human' }, row({ id: 'a1', voice: 'human_kai_fin' })]) {
      const { svc, paid } = door([clip])
      await expect(renderClip(ask({ replaceAudioId: 'a1' }), deps(svc, clip))).rejects.toMatchObject({ code: 'HUMAN_CLIP' })
      expect(paid).toEqual([])
    }
  })

  it('the other voice of a two-voice phrase (a different role) is new audio, not a re-voice', async () => {
    const { svc, paid } = door([row({ id: 'a1', role: 'target2', voice: LAYLA })])
    const out = await renderClip(ask(), deps(svc, null))
    expect(out.source).toBe('rendered')
    expect(paid).toEqual([WORDS])
  })
})

describe('what a permission row covers (still read for named-voice swaps)', () => {
  const at = { courseCode: COURSE, role: 'target1' }
  it('covers only its own course, in date, signed by Tom with his words, unrevoked, in its roles', () => {
    expect(gate.permissionCovers(permit(), at)).toBe(true)
    expect(gate.permissionCovers(permit({ course_code: 'ara_eg_for_eng' }), at)).toBe(false)
    expect(gate.permissionCovers(permit({ by: 'watson' }), at)).toBe(false)
    expect(gate.permissionCovers(permit({ why: '  ' }), at)).toBe(false)
    expect(gate.permissionCovers(permit({ until: new Date(Date.now() - 1000).toISOString() }), at)).toBe(false)
    expect(gate.permissionCovers(permit({ until: new Date(Date.now() + 40 * 86400e3).toISOString() }), at)).toBe(false)
    expect(gate.permissionCovers(permit({ revoked_at: new Date().toISOString() }), at)).toBe(false)
    expect(gate.permissionCovers(permit({ roles: ['known'] }), at)).toBe(false)
    expect(gate.permissionCovers(permit({ roles: ['target1', 'target2'] }), at)).toBe(true)
  })
})

describe('every route that names what it replaces reaches the gate', () => {
  it('the door calls the cast gate BEFORE assertMayRerecord (which logs the re-record), and both before any render', () => {
    const src = fs.readFileSync(path.join(__dirname, 'tts-service.cjs'), 'utf8')
    const speak = src.slice(src.indexOf('async function speak('), src.indexOf('/** What this process\'s door has done'))
    expect(speak.indexOf('assertCastVoice(')).toBeGreaterThan(0)
    expect(speak.indexOf('assertCastVoice(')).toBeLessThan(speak.indexOf('assertMayRerecord('))
    expect(speak.indexOf('assertMayRerecord(')).toBeGreaterThan(0)
    expect(speak.indexOf('assertCastVoice(')).toBeLessThan(speak.indexOf('renderWithRetry('))
    expect(speak.indexOf('assertMayRerecord(')).toBeLessThan(speak.indexOf('renderWithRetry('))
  })
  it('an existing same-words clip stored under a 2-letter code (de) is still seen when the render says deu', async () => {
    const old = { ...row({ id: '33333333-3333-4333-8333-333333333333', course: 'deu_for_eng', role: 'target2', text: 'Hallo', voice: 'azure_de-DE-ConradNeural', linked: true }), text_normalized: 'hallo', language: 'de' }
    const store = gate.memoryRerecordStore({ clips: [old], permissions: [] })
    await expect(gate.assertMayRerecord({ courseCode: 'deu_for_eng', slotRole: 'target2', voiceBound: true, language: 'deu', voiceId: 'cartesia_nico', text: 'Hallo' }, store))
      .resolves.toMatchObject({ open: true })
    expect(store.logged).toMatchObject([{ kind: 'permitted', replaced_audio_ids: [old.id] }])
  })
  it('every phase8 /regenerate-* door names what it replaces', () => {
    const src = fs.readFileSync(path.join(__dirname, 'phases/phase8-audio-v13.cjs'), 'utf8')
    const routes = [...src.matchAll(/app\.post\('\/(regenerate-[a-z-]+)\//g)].map(m => m[1])
    expect(routes.sort()).toEqual(['regenerate-lego', 'regenerate-phrase', 'regenerate-presentation', 'regenerate-presentations', 'regenerate-role', 'regenerate-single'])
    for (const r of ['regenerate-role', 'regenerate-single', 'regenerate-presentation', 'regenerate-phrase', 'regenerate-lego']) {
      const a = src.indexOf(`app.post('/${r}/`)
      const b = src.indexOf('app.post(', a + 10)
      expect(src.slice(a, b), r).toMatch(/replacing:/)
    }
  })
})

describe('Kai\'s approval token (Tom 2026-10-30, r-2026-10-30-kai-can-authorise-any-audio-work)', () => {
  const KAI = 'kai:2026-10-30:Kai approved replacing his own mic-test takes'
  it('the human-take guard accepts the same kai: token, and names no one else', () => {
    const g = require('./shared/human-take-guard.cjs')
    const current = { id: 'h', voice_id: 'human_kai_fin', origin: 'human' }, next = { id: 'n', voice_id: 'cartesia_x', origin: 'tts' }
    expect(g.checkReplacement({ current, next, tomApproval: KAI })).toMatchObject({ ok: true })
    expect(g.checkReplacement({ current, next, tomApproval: 'bob:2026-10-30:Bob approved this' }).ok).toBe(false)
    expect(g.approverOf(KAI)).toBe('kai')
  })
  it('the render request validates the approval shape', () => {
    const { validate } = require('./shared/audio-render-entry.cjs')
    const base = { courseCode: COURSE, role: 'target1', text: WORDS, purpose: 'p', requestedBy: 'kai' }
    expect(validate({ ...base, approval: KAI }).approval).toBe(KAI)
    expect(() => validate({ ...base, approval: 'yes' })).toThrow(/approval must look like/)
  })
})
