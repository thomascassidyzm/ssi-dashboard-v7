// cs #855: a Welsh course for speakers of any language may have its own known side voiced; the Welsh never is.
// Run: npx vitest run services/shared/welsh-known-line.test.cjs   (in memory: no database, no provider)
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
const { isHumanVoiceSlotBlocked, isHumanVoiceCourse, isWelshKnownLanguageSlot, assertNoHumanVoiceInQueue } = require('./human-voice-courses.cjs')
const { selectProvider } = require('./tts-provider-policy.cjs')
const { checkRender } = require('./voicing-policy.cjs')
const { ARAN_ENGLISH_CLONE, ARAN_ENGLISH_PRO_CLONE } = require('./aran-clone-standin.cjs')
const { TOM_CLONE_VOICES } = require('./welsh-no-tom-clone.cjs')
const { pureRefusal, refusalFor, assertWelshKnownLine } = require('./welsh-known-line.cjs')
const { loadPhase8 } = require('../phases/__fixtures__/phase8-sandbox.cjs')

const KOR = 'cym_for_kor'
const VOICE = 'azure_ko-KR-SunHiNeural'
const blocked = (courseCode, role, language) => isHumanVoiceSlotBlocked({ courseCode, role, language })

describe('the slot', () => {
  it('opens prompts, bookends and introductions in the course\'s own known language, however it is spelt', () => {
    for (const role of ['known', 'presentation', ...require('./listening-bookend-roles.cjs').LISTENING_BOOKEND_ROLES]) {
      for (const l of ['kor', 'ko', 'ko-KR']) expect(blocked(KOR, role, l)).toBe(false)
    }
    for (const [c, l] of [['cym_for_jpn', 'ja-JP'], ['cym_for_yor', 'yor'], ['cym_n_for_spa', 'es-MX'], ['cym_anthem_for_jpn', 'jpn'], ['cym_for_zho', 'cmn']]) expect(blocked(c, 'presentation', l)).toBe(false)
  })
  it('keeps the Welsh, an unstated language and any third language shut', () => {
    for (const role of ['target1', 'target2', 'known', 'presentation']) {
      for (const l of ['cym', 'cy', 'cy-GB', 'cym_n', '', null, undefined, 'jpn', 'bre', 'br']) expect(blocked(KOR, role, l)).toBe(true)
    }
    for (const role of ['target1', 'target2']) for (const l of ['kor', 'ko-KR']) expect(blocked(KOR, role, l)).toBe(true)
  })
  it('keeps Breton and Pennsylvania Dutch shut whole, and bulk queues shut to Welsh', () => {
    for (const [c, l] of [['bre_for_fra', 'fra'], ['bre_for_eng', 'eng'], ['pdc_for_eng', 'eng'], ['pdc_for_kor', 'kor']]) for (const r of ['known', 'presentation', 'target1']) expect(blocked(c, r, l)).toBe(true)
    expect(isHumanVoiceCourse(KOR)).toBe(true)
    expect(() => assertNoHumanVoiceInQueue([{ c: KOR }], { context: 'test', course: (i) => i.c })).toThrow(/human-voiced only/)
  })
  it('never answers for a course for English speakers, or a non-Welsh one', () => {
    for (const c of ['cym_n_for_eng', 'cym_s_for_eng', 'cym_nv2_for_eng', 'cym_sv2_for_eng', 'cym_anthem_for_eng', 'fra_for_kor']) {
      for (const l of ['eng', 'en-GB', 'kor', 'cym', null]) for (const r of ['known', 'presentation']) expect(isWelshKnownLanguageSlot({ courseCode: c, role: r, language: l })).toBe(false)
      expect(pureRefusal({ courseCode: c, text: 'The Welsh for dw i isio', voiceId: ARAN_ENGLISH_PRO_CLONE })).toBeNull()
    }
  })
  it('the provider ladder agrees', () => {
    const ask = (role, language) => () => selectProvider({ courseCode: KOR, role, language, voiceId: 'ko-KR-SunHiNeural', explicitProvider: 'azure' })
    expect(ask('known', 'ko-KR')().provider).toBe('azure')
    expect(ask('presentation', 'kor')().provider).toBe('azure')
    for (const [r, l] of [['target1', 'cym'], ['presentation', 'cym'], ['known', 'cy-GB'], ['target1', 'kor']]) expect(ask(r, l)).toThrow(/uman-voice/)
  })
})

describe('the line', () => {
  const line = (text, over = {}) => pureRefusal({ courseCode: KOR, text, voiceId: VOICE, language: 'kor', ...over })
  it('passes Korean, the brand name and TV', () => {
    for (const t of ['나는 지금 너와 웨일스어로 이야기하고 싶어', 'SaySomethingin에 오신 것을 환영합니다', 'TV를 보고 싶어', '10시에 만나요!']) expect(line(t)).toBeNull()
  })
  it('refuses Welsh in a Korean line, stored or spoken', () => {
    for (const t of ['"하고 싶어"는 웨일스어로 dw i isio입니다', 'dw i isio siarad', 'tŷ', 'NOS DA']) expect(line(t)).toMatchObject({ code: 'WELSH_IN_KNOWN_LINE' })
    expect(line('하고 싶어', { spokenText: '하고 싶어, dw i isio' })).toMatchObject({ code: 'WELSH_IN_KNOWN_LINE' })
  })
  it('refuses every Tom clone and both Aran clones, with or without the provider prefix', () => {
    for (const v of TOM_CLONE_VOICES) {
      expect(line('하고 싶어', { voiceId: `cartesia_${v}` })).toMatchObject({ code: 'VOICE_POLICY' })
      expect(checkRender({ text: '하고 싶어', language: 'kor', voiceId: `cartesia_${v}`, course: { course_code: KOR, known_lang: 'kor', target_lang: 'cym' }, role: 'known' }).allowed).toBe(false)
    }
    for (const v of [ARAN_ENGLISH_CLONE, ARAN_ENGLISH_PRO_CLONE]) for (const id of [v, v.replace(/^cartesia_/, '')]) expect(line('하고 싶어', { voiceId: id })).toMatchObject({ code: 'VOICE_POLICY' })
  })
  it('the chokepoint form throws a non-retriable refusal', () => {
    expect(() => assertWelshKnownLine({ courseCode: KOR, text: 'dw i isio', voiceId: VOICE, language: 'ko-KR' })).toThrow(/\(403\).*Welsh/)
    expect(() => assertWelshKnownLine({ courseCode: KOR, text: '하고 싶어', voiceId: VOICE, language: 'ko-KR' })).not.toThrow()
  })
})

const course = (code, known, target = 'cym') => ({ course_code: code, known_lang: known, target_lang: target, voice_config: { voices: { known: { voiceId: 'ko-KR-SunHiNeural', provider: 'azure' }, presentation: { voiceId: 'ko-KR-SunHiNeural', provider: 'azure' }, target1: { voiceId: 'ko-KR-SunHiNeural', provider: 'azure' } } } })
const tables = () => ({
  courses: [course(KOR, 'kor'), course('cym_for_spa', 'spa'), course('cym_n_for_eng', 'eng'), course('ita_for_cym', 'cym', 'ita'), course('cym_for_jpn', null), course('cym_for_ara', 'cym'), course('cym_for_rus', 'eng')],
  course_legos: [
    { id: 'l1', course_code: KOR, lego_id: 'S0001L01', seed_number: 1, known_text: '하고 싶어', target_text: 'dw i isio' },
    { id: 'l2', course_code: 'cym_for_spa', lego_id: 'S0001L01', seed_number: 1, known_text: 'quiero', target_text: 'dw i isio' },
  ],
  course_seeds: [{ id: 's2', course_code: 'cym_for_spa', seed_number: 1, known_text: 'quiero hablar galés', target_text: 'dw i isio siarad Cymraeg' }],
  course_practice_phrases: [['cym_for_spa', 'quiero'], ['ita_for_cym', 'dw i isio']].map(([c, k]) => ({ id: `${c}:p1`, course_code: c, known_text: k, target_text: 'x', phrase_role: 'use' })), course_audio: [], shared_audio: [],
})

describe('a known language that shares the Latin alphabet', () => {
  const { supabase } = loadPhase8({ tables: tables() })
  const ask = (o) => refusalFor({ courseCode: 'cym_for_spa', knownLang: 'spa', role: 'presentation', voiceId: 'azure_es-ES-ElviraNeural', language: 'spa', legoId: 'S0001L01', ...o }, { supabase })
  it('an introduction passes without the Welsh and is refused with it', async () => {
    expect(await ask({ text: 'Ahora, cómo decir quiero, como en quiero hablar galés' })).toBeNull()
    expect(await ask({ text: 'En galés, quiero es: dw i isio' })).toMatchObject({ code: 'WELSH_IN_KNOWN_LINE' })
    expect(await ask({ text: 'En galés: siarad' })).toMatchObject({ code: 'WELSH_IN_KNOWN_LINE' })
    expect(await ask({ text: 'Como en isio siarad' })).toMatchObject({ code: 'WELSH_IN_KNOWN_LINE' })
    expect(await ask({ text: 'Cómo decir quiero', spokenText: 'Cómo decir dw i isio' })).toMatchObject({ code: 'WELSH_IN_KNOWN_LINE' })
  })
  it('an introduction that cannot be checked is refused', async () => {
    for (const legoId of [null, 'S0999L01']) expect(await ask({ text: 'Cómo decir quiero', legoId })).toMatchObject({ code: 'WELSH_UNCHECKED' })
  })
  it('a prompt that is a stored Welsh line is refused; a Spanish one passes', async () => {
    expect(await ask({ role: 'known', text: 'dw i isio' })).toMatchObject({ code: 'WELSH_IN_KNOWN_LINE' })
    expect(await ask({ role: 'known', text: 'Dw i isio siarad Cymraeg.' })).toMatchObject({ code: 'WELSH_IN_KNOWN_LINE' })
    expect(await ask({ role: 'known', text: 'quiero' })).toBeNull()
  })
})

// The REAL /render handler and resolver, over the in-memory database and a provider double that only counts.
describe('through the one audio route', () => {
  let server, url, spoken
  beforeAll(async () => {
    process.env.SUPABASE_URL = 'http://127.0.0.1:9'
    process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_KEY = 'test-only'
    spoken = []
    const tts = { speak: async (text, provider, cfg) => { spoken.push({ text, provider, dryRun: cfg.door.dryRun }); return { wouldSpendChars: text.length } } }
    const { phase8 } = loadPhase8({ tables: tables(), tts, doubles: { '/agent-rate-cap.cjs': (m) => ({ ...m, createAgentRateCap: () => ({ admit: () => ({ ok: true, waitMs: 0 }) }) }) } })
    const clipLib = require('./clip-library.cjs') // the sandbox reloads services/, so take the copy phase8 holds
    clipLib.useClipLibrary(clipLib.memoryClipLibrary([]))
    await new Promise((r) => { server = phase8.listen(0, '127.0.0.1', r) })
    url = `http://127.0.0.1:${server.address().port}/render`
  })
  afterAll(() => server && server.close())
  const ask = async (body) => {
    spoken.length = 0
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ courseCode: KOR, dryRun: true, purpose: 'cs855 test', requestedBy: 'test', ...body }) })
    return { status: r.status, ...(await r.json()) }
  }
  it.each([['known', '하고 싶어'], ['presentation', '이제 하고 싶어라고 말하는 방법입니다']])('a Korean %s line gets as far as a dry-run price', async (role, text) => {
    expect(await ask({ role, text, legoId: 'S0001L01' })).toMatchObject({ status: 200, source: 'would-render' })
    expect(spoken).toHaveLength(1)
  })
  it.each([
    ['a Welsh target clip', { role: 'target1', text: 'dw i isio' }, 'HUMAN_VOICE_COURSE'],
    ['a Welsh clip in the second Welsh voice', { role: 'target2', text: 'dw i isio' }, 'HUMAN_VOICE_COURSE'],
    ['a Welsh clip labelled Korean', { role: 'target2', text: 'dw i isio', language: 'kor' }, 'HUMAN_VOICE_COURSE'],
    ['a course whose record names no known language', { courseCode: 'cym_for_jpn', role: 'known', text: '話したい', language: 'jpn' }, 'KNOWN_LANGUAGE_UNCLEAR'],
    ['a course whose record says its known side is Welsh', { courseCode: 'cym_for_ara', role: 'known', text: 'أريد', language: 'ara' }, 'KNOWN_LANGUAGE_UNCLEAR'],
    ['a prompt labelled Welsh', { role: 'known', text: 'dw i isio', language: 'cym' }, 'HUMAN_VOICE_COURSE'],
    ['Welsh called English', { role: 'known', text: 'dw i isio', language: 'eng' }, 'HUMAN_VOICE_COURSE'],
    ['a course whose record wrongly says English', { courseCode: 'cym_for_rus', role: 'known', text: 'dw i isio' }, 'HUMAN_VOICE_COURSE'],
    ['an introduction quoting the Welsh', { role: 'presentation', text: '웨일스어로 dw i isio입니다', legoId: 'S0001L01' }, 'WELSH_IN_KNOWN_LINE'],
    ['Aran\'s clone reading Korean', { role: 'known', text: '하고 싶어', voiceId: ARAN_ENGLISH_PRO_CLONE }, 'VOICE_POLICY'],
    ['Tom\'s clone reading Korean', { role: 'known', text: '하고 싶어', voiceId: `cartesia_${TOM_CLONE_VOICES[4]}` }, 'VOICE_POLICY'],
  ])('%s is refused before the provider', async (_n, body, code) => {
    const out = await ask(body)
    expect(out).toMatchObject({ ok: false, code })
    expect(spoken).toEqual([])
  })
  it.each([
    ['regenerate-presentation/cym_for_spa/S0001L01', { text: 'En galés: dw i isio' }],
    ['regenerate-phrase/cym_for_spa/cym_for_spa:p1', { roles: ['known'] }],
    ['regenerate-phrase/ita_for_cym/ita_for_cym:p1', { roles: ['known'] }],
  ])('%s sends the caller to the checked route', async (path, body) => {
    spoken.length = 0
    const r = await fetch(url.replace('render', path), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    expect(r.status).toBe(409)
    expect(await r.json()).toMatchObject({ code: 'HUMAN_VOICE_COURSE' })
    expect(spoken).toEqual([])
  })
  it('an English prompt on a Welsh course for English speakers still gets as far as a price', async () => {
    expect(await ask({ courseCode: 'cym_n_for_eng', role: 'known', text: 'I want to speak' })).toMatchObject({ status: 200, source: 'would-render' })
    expect(spoken).toHaveLength(1)
  })
  it.each([[undefined], ['cym'], ['cy'], ['cy-GB'], ['ita']])('Italian for Welsh speakers: the Welsh side stays refused, language stated as %s', async (language) => {
    for (const role of ['known', 'presentation']) {
      const out = await ask({ courseCode: 'ita_for_cym', role, text: 'dw i isio', language })
      expect(out).toMatchObject({ ok: false, code: 'HUMAN_VOICE_COURSE' })
      expect(spoken).toEqual([])
      expect(() => selectProvider({ courseCode: 'ita_for_cym', role, language: language || 'cym', voiceId: 'v1', explicitProvider: 'azure' })).toThrow(/403/)
    }
  })
  it('Italian for Welsh speakers: the Italian side is not refused as Welsh', () => {
    expect(isHumanVoiceSlotBlocked({ courseCode: 'ita_for_cym', role: 'target1', language: 'ita' })).toBe(false)
    expect(isHumanVoiceSlotBlocked({ courseCode: 'ita_for_cym', role: 'target2', language: 'ita' })).toBe(false)
  })
})
