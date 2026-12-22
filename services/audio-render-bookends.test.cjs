// Parent #340·AS: listening bookends use the one audio route. All I/O is fake;
// the real voice, human-slot, provider and per-language rules run in memory.
import { describe, it, expect, vi } from 'vitest'
const { renderClip, voiceSlotFor, roleNativeLanguage } = require('./shared/audio-render-entry.cjs')
const { LISTENING_BOOKEND_ROLES } = require('./shared/listening-bookend-roles.cjs')
const { resolveVoice } = require('./shared/resolve-voice.cjs')
const { checkRender } = require('./shared/voicing-policy.cjs')
const { selectProvider } = require('./shared/tts-provider-policy.cjs')
const { isHumanVoiceSlotBlocked } = require('./shared/human-voice-courses.cjs')
const { STANDIN_VOICE, CATRIN_ENGLISH_CLONE } = require('./shared/aran-clone-standin.cjs')

const lines = ['Now just listen for a while', 'Now start talking in the gaps again']
const codes = ['cym_nv2_for_eng', 'cym_sv2_for_eng', 'cym_n_for_eng', 'cym_s_for_eng']
const course = (code) => ({ course_code: code, known_lang: 'eng', target_lang: 'cym' })
const ask = (role, extra = {}) => ({ courseCode: codes[0], role, text: lines[LISTENING_BOOKEND_ROLES.indexOf(role)], purpose: 'bookend test', requestedBy: 'test', ...extra })

function harness(over = {}) {
  const deps = {
    courseBookend: vi.fn(async () => null),
    resolve: vi.fn(async (r) => {
      const language = r.language || roleNativeLanguage(r.role, course(r.courseCode))
      if (isHumanVoiceSlotBlocked({ ...r, language })) throw new Error('human slot blocked')
      const voice = resolveVoice({ course: course(r.courseCode), role: r.role, language })
      expect(voice.status).toBe('voice')
      return { language, voiceId: voice.voiceId, provider: 'cartesia', providerConfig: {} }
    }),
    link: vi.fn(async () => null),
    clipsInLanguage: vi.fn(async () => []),
    rerecordGranted: vi.fn(async () => null),
    speak: vi.fn(async (text, provider, cfg, maxRetries) => {
      expect(maxRetries).toBe(1)
      expect(checkRender({ text, language: cfg.door.language, voiceId: CATRIN_ENGLISH_CLONE, course: course(cfg.door.courseCode), role: cfg.door.slotRole }).allowed).toBe(true)
      return cfg.door.dryRun ? { wouldSpendChars: text.length } : { audioBuffer: Buffer.from('fake'), charsSpent: text.length }
    }),
    store: vi.fn(async () => ({ audioId: 'NEW', s3Key: 'mastered/NEW.mp3', durationMs: 1200 })),
    storeShared: vi.fn(),
    replace: vi.fn(async (r) => ({ audioId: r.replaceAudioId, s3Key: 'mastered/REPLACED.mp3', revision: 2 })),
    ...over,
  }
  return deps
}

describe.each(LISTENING_BOOKEND_ROLES)('%s through the one audio route', (role) => {
  it.each(codes)('uses the known voice and files one course role for %s', async (courseCode) => {
    const deps = harness()
    const result = await renderClip(ask(role, { courseCode }), deps)
    expect(voiceSlotFor(role)).toBe(role)
    expect(roleNativeLanguage(role, course(courseCode))).toBe('eng')
    expect(deps.courseBookend).toHaveBeenCalledWith(courseCode, role)
    expect(deps.resolve.mock.calls[0][0].role).toBe(role)
    expect(deps.store.mock.calls[0][0]).toMatchObject({ courseCode, role, voiceId: CATRIN_ENGLISH_CLONE, language: 'eng', text: ask(role).text })
    expect(deps.storeShared).not.toHaveBeenCalled()
    expect(deps.speak.mock.calls[0][2].door).toMatchObject({ courseCode, slotRole: role, voiceBound: true, dryRun: false })
    expect(result).toMatchObject({ source: 'rendered', audioId: 'NEW', role, voiceId: CATRIN_ENGLISH_CLONE })
  })

  it('answers with the existing role even when the requested words differ', async () => {
    const deps = harness({ courseBookend: vi.fn(async () => ({ audioId: 'OLD', text: 'Existing words', voiceId: 'azure_en-GB-SoniaNeural' })) })
    const result = await renderClip(ask(role, { text: 'Different words', dryRun: true }), deps)
    expect(result).toMatchObject({ source: 'library', existing: true, audioId: 'OLD', text: 'Existing words', charsSpent: 0, dryRun: true })
    expect(result.note).toContain('replaceAudioId')
    expect(deps.resolve).not.toHaveBeenCalled()
    expect(deps.speak).not.toHaveBeenCalled()
    expect(deps.store).not.toHaveBeenCalled()
  })

  it('links the known voice from the library before checking other voices or spending', async () => {
    const deps = harness({ link: vi.fn(async () => ({ audioId: 'LIB', voiceId: CATRIN_ENGLISH_CLONE })) })
    expect(await renderClip(ask(role), deps)).toMatchObject({ source: 'library', audioId: 'LIB', charsSpent: 0 })
    expect(deps.link.mock.calls[0][0]).toMatchObject({ role, voiceId: CATRIN_ENGLISH_CLONE, voiceBound: true })
    expect(deps.clipsInLanguage).not.toHaveBeenCalled()
    expect(deps.speak).not.toHaveBeenCalled()
  })

  it.each([false, true])('keeps EXISTS_IN_LANGUAGE, including dryRun=%s', async (dryRun) => {
    const deps = harness({ clipsInLanguage: vi.fn(async () => [{ id: 'SONIA', course_code: 'fra_for_eng', role, voice_id: 'azure_en-GB-SoniaNeural' }]) })
    await expect(renderClip(ask(role, { dryRun }), deps)).rejects.toMatchObject({ code: 'EXISTS_IN_LANGUAGE', status: 409, existing: [{ audioId: 'SONIA' }] })
    expect(deps.rerecordGranted).toHaveBeenCalledWith({ courseCode: codes[0], role, approval: null, podLine: false })
    expect(deps.speak).not.toHaveBeenCalled()
    expect(deps.store).not.toHaveBeenCalled()
  })

  it('passes the existing approval authority the bookend role and reports a dry cost without storing', async () => {
    const approval = 'kai:2026-12-08:bookend test'
    const deps = harness({
      clipsInLanguage: vi.fn(async () => [{ id: 'SONIA', course_code: 'fra_for_eng', role, voice_id: 'azure_en-GB-SoniaNeural' }]),
      rerecordGranted: vi.fn(async (r) => r.approval === approval ? { by: 'kai' } : null),
    })
    const result = await renderClip(ask(role, { approval, dryRun: true }), deps)
    expect(result).toMatchObject({ source: 'would-render', dryRun: true, charsSpent: 0, wouldSpendChars: ask(role).text.length, voiceId: CATRIN_ENGLISH_CLONE })
    expect(deps.rerecordGranted).toHaveBeenCalledWith({ courseCode: codes[0], role, approval, podLine: false })
    expect(deps.speak.mock.calls[0][2].door).toMatchObject({ approval, slotRole: role, dryRun: true })
    expect(deps.store).not.toHaveBeenCalled()
  })

  it('propagates the spend guard refusal without a retry or write', async () => {
    const refusal = Object.assign(new Error('spend refused'), { code: 'TTS_SPEND_GUARD' })
    const deps = harness({ speak: vi.fn(async () => { throw refusal }) })
    await expect(renderClip(ask(role), deps)).rejects.toBe(refusal)
    expect(deps.speak).toHaveBeenCalledTimes(1)
    expect(deps.store).not.toHaveBeenCalled()
  })

  it('replaceAudioId replaces the named row through the existing re-record path', async () => {
    const deps = harness({ loadClip: vi.fn(async () => ({ id: 'OLD', course_code: codes[0], role, language: 'eng', voice_id: CATRIN_ENGLISH_CLONE, origin: 'tts', text: ask(role).text, s3_key: 'mastered/OLD.mp3' })) })
    expect(await renderClip(ask(role, { replaceAudioId: 'OLD' }), deps)).toMatchObject({ audioId: 'OLD', revision: 2 })
    expect(deps.resolve.mock.calls[0][0]).toMatchObject({ role, voiceId: CATRIN_ENGLISH_CLONE })
    expect(deps.replace.mock.calls[0][0]).toMatchObject({ role, replaceAudioId: 'OLD' })
    expect(deps.courseBookend).not.toHaveBeenCalled()
    expect(deps.store).not.toHaveBeenCalled()
  })

  it('requires words and refuses LEGO, pod-piece or pod-speaker variants', async () => {
    const deps = harness()
    await expect(renderClip(ask(role, { text: '' }), deps)).rejects.toThrow(/text/)
    for (const extra of [{ legoId: 'S0001L01' }, { trial: true, startedBy: 'test', podSide: 'known' }, { podSentenceId: 'P1' }]) {
      await expect(renderClip(ask(role, extra), deps)).rejects.toMatchObject({ code: 'SHARED_ROLE_ALONE' })
    }
    expect(deps.resolve).not.toHaveBeenCalled()
  })
})

describe('bookends widen only the English known-side Welsh slot', () => {
  it.each(codes)('resolves and permits Catrin\'s clone for both roles on %s', (courseCode) => {
    for (const role of LISTENING_BOOKEND_ROLES) {
      for (const language of ['eng', 'en-GB']) {
        expect(isHumanVoiceSlotBlocked({ courseCode, role, language })).toBe(false)
        expect(resolveVoice({ course: course(courseCode), role, language })).toMatchObject({ status: 'voice', voiceId: CATRIN_ENGLISH_CLONE })
        expect(selectProvider({ courseCode, role, language, voiceId: CATRIN_ENGLISH_CLONE, explicitProvider: 'cartesia' }).provider).toBe('cartesia')
      }
      for (const language of ['cym', 'cy', 'fra', null]) expect(isHumanVoiceSlotBlocked({ courseCode, role, language })).toBe(true)
    }
    for (const role of ['target1', 'target2', 'presentation', 'welcome', 'instruction', 'encouragement', 'bookend_other']) {
      expect(isHumanVoiceSlotBlocked({ courseCode, role, language: 'eng' })).toBe(true)
    }
  })

  it('keeps Breton and pdc shut and the nv2/sv2 provider rule bound to the two clones', () => {
    for (const role of LISTENING_BOOKEND_ROLES) {
      for (const courseCode of ['bre_for_eng', 'pdc_for_eng']) expect(isHumanVoiceSlotBlocked({ courseCode, role, language: 'eng' })).toBe(true)
      for (const courseCode of codes.slice(0, 2)) {
        expect(() => selectProvider({ courseCode, role, language: 'eng', voiceId: 'azure_en-GB-SoniaNeural', explicitProvider: 'azure' })).toThrow(/Human-voice/)
        expect(checkRender({ course: course(courseCode), role, language: 'eng', voiceId: 'azure_en-GB-SoniaNeural', text: ask(role).text }).allowed).toBe(false)
      }
    }
  })
})

const grants = require('./shared/rerecord-gate.cjs')
describe('named bookend voice swaps (#646)', () => {
  it.each(LISTENING_BOOKEND_ROLES)('requires a scoped grant and carries %s to the cap gate', async role => {
    const voiceId = 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9'
    const req = ask(role, { courseCode: 'hye_for_eng', replaceAudioId: 'old', voiceId, dryRun: true })
    const deps = harness({
      loadClip: async () => ({ id: 'old', course_code: req.courseCode, role, voice_id: 'azure_en-GB-SoniaNeural', language: 'eng', origin: 'tts' }),
      resolve: vi.fn(async r => ({ voiceId: r.voiceId, language: 'eng', provider: 'cartesia', providerConfig: {} })),
      speak: vi.fn(async () => ({ wouldSpendChars: 20 })),
    })
    try {
      grants.useRerecordStore(grants.memoryRerecordStore())
      await expect(renderClip(req, deps)).rejects.toMatchObject({ code: 'VOICE_MISMATCH' })
      expect(deps.speak).not.toHaveBeenCalled()
      grants.useRerecordStore(grants.memoryRerecordStore({ permissions: [{ id: 1, course_code: req.courseCode, roles: [role], by: 'Tom', why: `Approved target_voice_id=${voiceId}`, at: new Date().toISOString(), until: new Date(Date.now() + 86400000).toISOString(), max_clips: 1 }] }))
      expect(await renderClip(req, deps)).toMatchObject({ source: 'would-render', voiceId })
      expect(deps.resolve.mock.calls[0][0]).toMatchObject({ role, voiceId })
      expect(deps.speak.mock.calls[0][2].door).toMatchObject({ individual: false, namedVoiceSwap: true, slotRole: role })
      expect(deps.replace).not.toHaveBeenCalled()
    } finally { grants.useRerecordStore(null) }
  })
})

describe("Aran's usual pace on guide clips (#869)", () => {
  const stand = require('./shared/aran-clone-standin.cjs')
  const role = LISTENING_BOOKEND_ROLES[0]
  const usual = stand.GUIDE_PACE_ON ? stand.ARAN_PRO_USUAL_PACE : undefined   // off until Tom's yes
  const trialDeps = () => harness({ resolve: vi.fn(async (r) => ({ language: 'eng', voiceId: r.voiceId, provider: 'cartesia', providerConfig: {} })), speak: vi.fn(async () => ({ audioBuffer: Buffer.from('x'), charsSpent: 1 })), storeTrial: vi.fn(async () => ({ audioId: 'trial_X' })) })
  const trial = (extra) => ask(role, { trial: true, startedBy: 'test', voiceId: STANDIN_VOICE, ...extra })

  it('never touches a Welsh listening cue, which is Catrin at her own speed', async () => {
    const deps = harness()
    await renderClip(ask(role), deps)
    expect(deps.speak.mock.calls[0][2].paceTempo).toBeUndefined()
    expect(deps.store.mock.calls[0][0].tempo).toBeUndefined()
  })

  it('is the default of an audition, and an explicit speed wins', async () => {
    for (const [extra, tempo] of [[{}, usual], [{ role: 'known' }, usual], [{ speed: 1 }, undefined], [{ speed: 1.1 }, 1.1]]) {
      const deps = trialDeps()
      await renderClip(trial(extra), deps)
      expect(deps.storeTrial.mock.calls[0][0].tempo).toBe(tempo)
    }
  })

  it('leaves lesson slots, pod clips, other voices and other languages alone', () => {
    const v = { voiceId: STANDIN_VOICE, language: 'eng' }
    expect(stand.guidePace({ ...v, role: 'instruction' }, true)).toBe(1.25)
    expect(stand.guidePace({ ...v, role: 'instruction' }, false)).toBe(1)
    expect(stand.guidePace({ ...v, role: 'known' }, true)).toBe(1)
    expect(stand.auditionPace({ ...v, role: 'known', podSide: 'known' }, true)).toBe(1)
    expect(stand.guidePace({ ...v, role: 'instruction', language: 'cym' }, true)).toBe(1)
    expect(stand.guidePace({ role: 'instruction', language: 'eng', voiceId: 'azure_en-GB-SoniaNeural' }, true)).toBe(1)
  })
})

describe('filing the takes Tom heard on the Welsh courses (#869)', () => {
  const entry = require('./shared/adopt-exception-welsh-listening-cues-869.json')
  const adoptReq = (clip, courseCode, extra = {}) => ({ courseCode, role: clip.role, text: clip.text, adoptS3Key: clip.key, purpose: '#869', requestedBy: 'test', ...extra })
  const adopting = (over = {}) => harness({ adopt: vi.fn(async (x) => x.dryRun ? { s3Key: null } : { audioId: 'NEW', s3Key: 'mastered/NEW.mp3' }), ...over })

  it('names one take per role, for the four Welsh courses in Catrin\'s voice at natural speed', () => {
    expect(entry.clips.map(c => c.role)).toEqual([...LISTENING_BOOKEND_ROLES])
    expect(entry.courseCodes).toEqual(codes)
    expect(entry.voiceId).toBe(CATRIN_ENGLISH_CLONE)
    expect(entry.speed).toBe(1)
  })

  it.each(codes)('dry-runs both takes on %s without speaking', async (courseCode) => {
    for (const clip of entry.clips) {
      const deps = adopting()
      expect(await renderClip(adoptReq(clip, courseCode, { dryRun: true }), deps)).toMatchObject({ source: 'would-adopt', charsSpent: 0 })
      expect(deps.speak).not.toHaveBeenCalled()
    }
  })

  it('files nothing until approved, then files, and never a second cue on a course that has one', async () => {
    const [clip] = entry.clips
    const was = entry.approved
    try {
      entry.approved = null
      const waiting = adopting()
      await expect(renderClip(adoptReq(clip, codes[0]), waiting)).rejects.toMatchObject({ code: 'ADOPT_EXCEPTION_MISMATCH' })
      expect(waiting.adopt).not.toHaveBeenCalled()
      entry.approved = 'test'
      expect(await renderClip(adoptReq(clip, codes[0]), adopting())).toMatchObject({ source: 'adopted', audioId: 'NEW' })
      const held = adopting({ courseBookend: vi.fn(async () => ({ audioId: 'OLD' })) })
      expect(await renderClip(adoptReq(clip, codes[0]), held)).toMatchObject({ existing: true, audioId: 'OLD' })
      expect(held.adopt).not.toHaveBeenCalled()
    } finally { entry.approved = was }
  })

  it('refuses another course or the other role', async () => {
    const [clip] = entry.clips
    await expect(renderClip(adoptReq(clip, 'fra_for_eng', { dryRun: true }), adopting())).rejects.toMatchObject({ code: 'ADOPT_EXCEPTION_MISMATCH' })
    await expect(renderClip(adoptReq(clip, codes[0], { dryRun: true, role: LISTENING_BOOKEND_ROLES[1] }), adopting())).rejects.toMatchObject({ code: 'ADOPT_EXCEPTION_MISMATCH' })
  })
})
