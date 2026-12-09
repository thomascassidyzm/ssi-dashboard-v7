import { describe, it, expect } from 'vitest'
const { slotVoiceException, EXCEPTIONS } = require('./slot-voice-exceptions.cjs')
const { courseSpokenFor } = require('./pronunciation-overrides.cjs')
const { checkRender } = require('./voicing-policy.cjs')

const TOM = 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9'
const CHARLOTTE = 'cartesia_71a7ad14-091c-4e8e-a314-022ece01c121'

describe('one-slot voice exceptions', () => {
  it('lets Tom-006 into swe_for_eng S0059L02 presentation only (Kai 2026-11-11)', () => {
    expect(slotVoiceException({ courseCode: 'swe_for_eng', legoId: 'S0059L02', role: 'presentation', voiceId: TOM })).toBeTruthy()
    expect(slotVoiceException({ courseCode: 'swe_for_eng', legoId: 'S0059L02', role: 'presentation', voiceId: 'd293d509-eb96-4df4-8cfd-80a693aa49a9' })).toBeTruthy()
  })
  it('lets Tom-006 into spa_for_eng S0182L04 presentation only (Kai 2026-11-11 15:03Z)', () => {
    expect(slotVoiceException({ courseCode: 'spa_for_eng', legoId: 'S0182L04', role: 'presentation', voiceId: TOM })).toBeTruthy()
    expect(slotVoiceException({ courseCode: 'spa_for_eng', legoId: 'S0182L04', role: 'presentation', voiceId: CHARLOTTE })).toBeNull()
  })
  it('is no general bypass: other slot, role, course or voice is checked as normal', () => {
    expect(slotVoiceException({ courseCode: 'swe_for_eng', legoId: 'S0059L01', role: 'presentation', voiceId: TOM })).toBeNull()
    expect(slotVoiceException({ courseCode: 'swe_for_eng', legoId: 'S0059L02', role: 'known', voiceId: TOM })).toBeNull()
    expect(slotVoiceException({ courseCode: 'kor_for_eng', legoId: 'S0059L02', role: 'presentation', voiceId: TOM })).toBeNull()
    expect(slotVoiceException({ courseCode: 'swe_for_eng', legoId: 'S0059L02', role: 'presentation', voiceId: CHARLOTTE })).toBeNull()
    expect(slotVoiceException({ courseCode: 'swe_for_eng', legoId: null, role: 'presentation', voiceId: TOM })).toBeNull()
    expect(EXCEPTIONS).toHaveLength(2)
    expect(slotVoiceException({ courseCode: 'spa_for_eng', legoId: 'S0182L03', role: 'presentation', voiceId: TOM })).toBeNull()
  })
  it('the S0059L02 intro line is sent with the IPA does', () => {
    expect(courseSpokenFor({ courseCode: 'swe_for_eng', text: "The Swedish for: 'does', is:" })).toBe("The Swedish for: '<<ˈ|d|ʌ|z>>', is:")
  })
  it('the voicing policy lets the whole Tom-006 intro through for S0059L02 only', () => {
    const course = { course_code: 'swe_for_eng', known_lang: 'eng', target_lang: 'swe' }
    const r = { text: "The Swedish for: 'does', is:", language: 'eng', voiceId: TOM, course, role: 'presentation' }
    expect(checkRender({ ...r, legoId: 'S0059L02' }).allowed).toBe(true)
    expect(checkRender({ ...r, legoId: 'S0059L01' }).allowed).toBe(false)
  })
})

const { namedVoiceGrant } = require('./slot-voice-exceptions.cjs')
const grant = (extra = {}) => ({ course_code: 'hye_for_eng', roles: ['bookend_listen_intro'], by: 'Tom (attested message)', why: `Approved target_voice_id=${TOM}`, at: new Date().toISOString(), until: new Date(Date.now() + 86400000).toISOString(), ...extra })
const want = { courseCode: 'hye_for_eng', role: 'bookend_listen_intro', voiceId: TOM }
describe('named voice grants', () => {
  it('accepts only the named voice, course and explicit role', async () => {
    const store = { permissions: async () => [grant()] }
    expect(await namedVoiceGrant(want, store)).toBeTruthy()
    for (const other of [{ courseCode: 'fra_for_eng' }, { role: 'known' }, { voiceId: CHARLOTTE }]) expect(await namedVoiceGrant({ ...want, ...other }, store)).toBeNull()
  })
  it.each([{ why: 're-record in Tom-006' }, { roles: null }, { revoked_at: 'today' }, { by: 'Kai' }, { until: '2020-01-01' }, { max_clips: 1, used: 1 }, { why: `target_voice_id=${TOM} target_voice_id=${CHARLOTTE}` }])('refuses invalid or exhausted grant %j', async extra => {
    expect(await namedVoiceGrant(want, { permissions: async () => [grant(extra)] })).toBeNull()
  })
  it('allows the last rendered clip to be linked after its render exhausts the cap', async () => {
    expect(await namedVoiceGrant({ ...want, linking: true }, { permissions: async () => [grant({ max_clips: 1, used: 1 })] })).toBeTruthy()
  })
  it('fails closed on unreadable permissions', async () => {
    await expect(namedVoiceGrant(want, { permissions: async () => { throw new Error('unreadable') } })).rejects.toThrow('unreadable')
  })
})

it('the TTS policy accepts a named grant but keeps provider and Welsh prohibitions', async () => {
  const policy = require('./voicing-policy.cjs')
  const resolver = require('./resolve-voice.cjs')
  const gate = require('./rerecord-gate.cjs')
  policy.useCourseRow(async courseCode => ({ course_code: courseCode, known_lang: 'eng', target_lang: 'hye' }))
  resolver.useCast({ roles: [], voices: [] })
  const request = { courseCode: 'hye_for_eng', role: 'bookend_listen_intro', voiceId: CHARLOTTE, language: 'eng', text: 'Now listen.' }
  try {
    gate.useRerecordStore(gate.memoryRerecordStore())
    await expect(policy.assertRenderAllowed(request)).rejects.toMatchObject({ reason: 'disagrees-with-resolve-voice' })
    gate.useRerecordStore(gate.memoryRerecordStore({ permissions: [grant({ why: `Approved target_voice_id=${CHARLOTTE}` })] }))
    await expect(policy.assertRenderAllowed(request)).resolves.toBeUndefined()
    await expect(policy.assertRenderAllowed({ ...request, voiceId: 'xai_eve' })).rejects.toMatchObject({ reason: 'xai-banned' })
    await expect(policy.assertRenderAllowed({ ...request, courseCode: 'cym_for_eng', voiceId: TOM })).rejects.toMatchObject({ reason: 'tom-clone-welsh' })
  } finally { gate.useRerecordStore(null); policy.useCourseRow(null); resolver.useCast(null) }
})
