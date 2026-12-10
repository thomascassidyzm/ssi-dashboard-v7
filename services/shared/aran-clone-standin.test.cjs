/**
 * Aran's clone as a stand-in on the nv2/sv2 English known side (Aran 2026-10-29, job #557;
 * services/shared/aran-clone-standin.cjs). The ALLOWED case is one slot in one voice; every neighbour of it —
 * the Welsh side, the live courses, intros, other voices, Tom's clones — is REFUSED exactly as before.
 */
import { describe, it, expect } from 'vitest'
import standIn from './aran-clone-standin.cjs'
import hv from './human-voice-courses.cjs'
import rv from './resolve-voice.cjs'
import policy from './voicing-policy.cjs'
import providerPolicy from './tts-provider-policy.cjs'
const { STANDIN_VOICE: ARAN_ENGLISH_CLONE, isCloneStandInSlot, isReplaceableStandIn } = standIn  // the switchable voice
const { isHumanVoiceSlotBlocked, isHumanVoiceCourse } = hv
const { resolveVoice, checkPointer, TOM_006 } = rv
const { checkRender } = policy
const { selectProvider } = providerPolicy

const course = (code) => ({ course_code: code, known_lang: 'eng', target_lang: 'cym' })
const NV2 = course('cym_nv2_for_eng'), SV2 = course('cym_sv2_for_eng')
const LIVE = [course('cym_n_for_eng'), course('cym_s_for_eng')]
const BARE_CLONE = ARAN_ENGLISH_CLONE.replace(/^cartesia_/, '')

describe('allowed: the English known slot of cym_nv2_for_eng / cym_sv2_for_eng, in Aran\'s clone', () => {
  it('the slot test, the human-voice slot gate, resolveVoice, the render door, the pointer check and the provider ladder all agree', () => {
    for (const c of [NV2, SV2]) {
      expect(isCloneStandInSlot({ courseCode: c.course_code, role: 'known', language: 'eng' })).toBe(true)
      expect(isHumanVoiceSlotBlocked({ courseCode: c.course_code, role: 'known', language: 'eng' })).toBe(false)
      expect(isHumanVoiceSlotBlocked({ courseCode: c.course_code, role: 'known', language: 'en-GB' })).toBe(false)
      expect(resolveVoice({ course: c, role: 'known' }, null)).toMatchObject({ status: 'voice', voiceId: ARAN_ENGLISH_CLONE, rule: 'aran-clone-standin' })
      expect(checkRender({ text: 'I want to speak', language: 'eng', voiceId: ARAN_ENGLISH_CLONE, course: c, role: 'known' })).toMatchObject({ allowed: true })
      expect(checkPointer({ course: c, role: 'known', clip: { voice_id: ARAN_ENGLISH_CLONE, language: 'eng', origin: 'tts' } }, null)).toMatchObject({ ok: true })
      expect(selectProvider({ courseCode: c.course_code, role: 'known', language: 'eng', voiceId: BARE_CLONE, explicitProvider: 'cartesia' }))
        .toMatchObject({ provider: 'cartesia', voiceId: BARE_CLONE })
    }
  })
  it('a clone clip in that slot is a stand-in a real take may replace', () => {
    expect(isReplaceableStandIn({ courseCode: 'cym_nv2_for_eng', role: 'known', voiceId: ARAN_ENGLISH_CLONE })).toBe(true)
    expect(isReplaceableStandIn({ courseCode: 'cym_sv2_for_eng', role: 'known', voiceId: BARE_CLONE })).toBe(true)
  })
})

describe('allowed: the English known slot of the live cym_n_for_eng / cym_s_for_eng, in Aran\'s PRO clone (Tom 2026-11-16 11:40Z, Kai 12:38Z)', () => {
  it('resolveVoice casts the PRO clone, the door and the pointer check accept it, at the known-side pace', () => {
    for (const c of LIVE) {
      expect(standIn.isAranProKnownSlot({ courseCode: c.course_code, role: 'known', language: 'eng' })).toBe(true)
      expect(isHumanVoiceSlotBlocked({ courseCode: c.course_code, role: 'known', language: 'eng' })).toBe(false)
      expect(resolveVoice({ course: c, role: 'known' }, null)).toMatchObject({ status: 'voice', voiceId: standIn.ARAN_ENGLISH_PRO_CLONE, rule: 'aran-pro-known' })
      expect(checkRender({ text: 'I find it', language: 'eng', voiceId: standIn.ARAN_ENGLISH_PRO_CLONE, course: c, role: 'known' })).toMatchObject({ allowed: true })
      expect(checkPointer({ course: c, role: 'known', clip: { voice_id: standIn.ARAN_ENGLISH_PRO_CLONE, language: 'eng', origin: 'tts' } }, null)).toMatchObject({ ok: true })
    }
    expect(standIn.ARAN_PRO_KNOWN_PACE).toBeGreaterThan(1.0) // "speed it up a bit"
    expect(standIn.ARAN_PRO_KNOWN_PACE).toBeLessThanOrEqual(1.2)
  })
  it('only the PRO clone: Charlotte or the retired instant clone on that slot is refused by the door', () => {
    for (const c of LIVE) {
      expect(checkRender({ text: 'I find it', language: 'eng', voiceId: 'cartesia_71a7ad14-091c-4e8e-a314-022ece01c121', course: c, role: 'known' }).allowed).toBe(false)
      expect(checkRender({ text: 'I find it', language: 'eng', voiceId: standIn.ARAN_ENGLISH_CLONE, course: c, role: 'known' }).allowed).toBe(false)
    }
  })
  it('no other Welsh course gains it', () => {
    for (const code of ['cym_for_yor', 'cym_anthem_for_eng', 'cym_nv2_for_eng', 'bre_for_fra', 'pdc_for_eng']) {
      expect(standIn.isAranProKnownSlot({ courseCode: code, role: 'known', language: 'eng' })).toBe(false)
    }
  })
})

describe('refused: everything else stays human-only', () => {
  it('the Welsh side stays blocked; English presentations open for Aran (Tom cs190 correction)', () => {
    for (const c of [NV2, SV2]) {
      expect(isHumanVoiceCourse(c.course_code)).toBe(true)
      for (const role of ['target1', 'target2']) {
        expect(isHumanVoiceSlotBlocked({ courseCode: c.course_code, role, language: 'cym' })).toBe(true)
        expect(() => selectProvider({ courseCode: c.course_code, role, language: 'cym', voiceId: BARE_CLONE, explicitProvider: 'cartesia' })).toThrow(/Human-voice/)
      }
      expect(isHumanVoiceSlotBlocked({ courseCode: c.course_code, role: 'presentation', language: 'eng' })).toBe(false)
      expect(resolveVoice({ course: c, role: 'presentation' }, null).voiceId).toBe(standIn.ARAN_ENGLISH_PRO_CLONE)
    }
  })
  it('a known-role call that names Welsh, or names nothing, is not the stand-in slot', () => {
    expect(isHumanVoiceSlotBlocked({ courseCode: 'cym_nv2_for_eng', role: 'known', language: 'cym' })).toBe(true)
    expect(isHumanVoiceSlotBlocked({ courseCode: 'cym_nv2_for_eng', role: 'known', language: 'cy' })).toBe(true)
    expect(isHumanVoiceSlotBlocked({ courseCode: 'cym_nv2_for_eng', role: 'known', language: null })).toBe(true)
  })
  it('the live courses cym_n_for_eng / cym_s_for_eng: the Welsh and intros stay blocked, Tom\'s clone stays refused', () => {
    for (const c of LIVE) {
      for (const role of ['target1', 'target2']) {
        expect(isHumanVoiceSlotBlocked({ courseCode: c.course_code, role, language: 'cym' })).toBe(true)
        expect(() => selectProvider({ courseCode: c.course_code, role, language: 'cym', voiceId: BARE_CLONE, explicitProvider: 'cartesia' })).toThrow(/Human-voice/)
        expect(resolveVoice({ course: c, role }, null).voiceId).not.toBe(ARAN_ENGLISH_CLONE)
      }
      expect(isHumanVoiceSlotBlocked({ courseCode: c.course_code, role: 'presentation', language: 'eng' })).toBe(false)
      expect(standIn.isAranProKnownSlot({ courseCode: c.course_code, role: 'known', language: 'cym' })).toBe(false)
      expect(standIn.isAranProKnownSlot({ courseCode: c.course_code, role: 'known', language: null })).toBe(false)
      expect(standIn.isAranProKnownSlot({ courseCode: c.course_code, role: 'presentation', language: 'eng' })).toBe(false)
      expect(checkRender({ text: 'I want to speak', language: 'eng', voiceId: TOM_006, course: c, role: 'known' }).allowed).toBe(false)
      expect(checkPointer({ course: c, role: 'known', clip: { voice_id: TOM_006, language: 'eng', origin: 'tts' } }, null)).toMatchObject({ ok: false, reason: 'tom-clone-welsh' })
      expect(isReplaceableStandIn({ courseCode: c.course_code, role: 'known', voiceId: ARAN_ENGLISH_CLONE })).toBe(false)
    }
  })
  it('only the clone: Tom-006 or any other voice on the stand-in slot is refused by the door and the ladder', () => {
    expect(checkRender({ text: 'I want to speak', language: 'eng', voiceId: TOM_006, course: NV2, role: 'known' }).allowed).toBe(false)
    expect(checkRender({ text: 'I want to speak', language: 'eng', voiceId: 'cartesia_71a7ad14-091c-4e8e-a314-022ece01c121', course: NV2, role: 'known' }).allowed).toBe(false)
    expect(() => selectProvider({ courseCode: 'cym_nv2_for_eng', role: 'known', language: 'eng', voiceId: '71a7ad14-091c-4e8e-a314-022ece01c121', explicitProvider: 'cartesia' })).toThrow(/Human-voice/)
    expect(isReplaceableStandIn({ courseCode: 'cym_nv2_for_eng', role: 'known', voiceId: TOM_006 })).toBe(false)
  })
  it('other Welsh courses, Breton and Pennsylvania Dutch are untouched', () => {
    for (const code of ['cym_for_yor', 'cym_anthem_for_eng', 'bre_for_fra', 'pdc_for_eng']) {
      expect(isHumanVoiceSlotBlocked({ courseCode: code, role: 'known', language: 'eng' })).toBe(true)
    }
    expect(isHumanVoiceSlotBlocked({ courseCode: 'fra_for_eng', role: 'known', language: 'eng' })).toBe(false) // not a human-voice course at all
  })
})

describe('pace by belt (Aran 2026-11-03, job #579)', () => {
  const { beltOf, standInSpeed, seedPositionOfSlot, STANDIN_PACE } = standIn
  it('belt thresholds are the course belts', () => {
    expect([1, 7, 8, 19, 20, 39, 40, 79, 80, 149, 150, 279, 280, 399, 400].map(beltOf)).toEqual(
      ['white', 'white', 'yellow', 'yellow', 'orange', 'orange', 'green', 'green', 'blue', 'blue', 'purple', 'purple', 'brown', 'brown', 'black'])
  })
  it('white/yellow keep today\'s pace, orange/green a bit quicker, blue and up quicker still', () => {
    expect(standInSpeed(1)).toBe(1.0); expect(standInSpeed(19)).toBe(1.0)
    expect(standInSpeed(20)).toBeGreaterThan(1.0); expect(standInSpeed(79)).toBe(standInSpeed(20))
    expect(standInSpeed(80)).toBeGreaterThan(standInSpeed(79)); expect(standInSpeed(500)).toBe(standInSpeed(80))
    for (const v of Object.values(STANDIN_PACE)) expect(v).toBeLessThanOrEqual(1.5) // Cartesia's ceiling
  })
  it('an unplaceable line is never sped up', () => {
    expect(standInSpeed(null)).toBe(1.0); expect(standInSpeed(0)).toBe(1.0)
  })
  it('a slot\'s position: seed number, or the seed of its LEGO', () => {
    expect(seedPositionOfSlot({ seedNumber: 55 })).toBe(55)
    expect(seedPositionOfSlot({ phraseId: 'cym_sv2_for_eng:S0014L01B08' })).toBe(14)
    expect(seedPositionOfSlot({ legoId: 'S0123L02' })).toBe(123)
    expect(seedPositionOfSlot({ phraseId: 'nonsense' })).toBe(null)
  })
})
