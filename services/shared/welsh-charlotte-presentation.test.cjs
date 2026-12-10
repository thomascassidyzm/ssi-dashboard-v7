import { describe, it, expect, vi } from 'vitest'
import { renderClip } from './audio-render-entry.cjs'
import { isHumanVoiceSlotBlocked } from './human-voice-courses.cjs'
import { resolveVoice } from './resolve-voice.cjs'
import { selectProvider } from './tts-provider-policy.cjs'
const CHARLOTTE = 'cartesia_71a7ad14-091c-4e8e-a314-022ece01c121'

describe('Tom cs190: Welsh v2 Charlotte presentation path', () => {
  for (const courseCode of ['cym_nv2_for_eng', 'cym_sv2_for_eng']) {
    it(`${courseCode} reaches the normal splice and links its LEGO`, async () => {
      const course = { course_code: courseCode, known_lang: 'eng', target_lang: 'cym' }
      expect(resolveVoice({ course, role: 'presentation' }, null).voiceId).toBe(CHARLOTTE)
      expect(selectProvider({ courseCode, role: 'presentation', language: 'eng', voiceId: CHARLOTTE, explicitProvider: 'cartesia' }).provider).toBe('cartesia')
      expect(() => selectProvider({ courseCode, role: 'presentation', language: 'eng', voiceId: 'en-GB-AdaMultilingualNeural', explicitProvider: 'azure' })).toThrow(/Human-voice/)
      const deps = {
        humanIntro: vi.fn(() => { throw new Error('wrong Aran path') }),
        resolve: async () => ({ language: 'eng', voiceId: CHARLOTTE }),
        link: async () => null,
        spliceIntro: vi.fn(async () => ({ ok: true, source: 'spliced', audioId: 'clip', s3Key: 'key' })),
        linkLego: vi.fn(async () => ({ linked: true })), speak: vi.fn(),
      }
      const out = await renderClip({ courseCode, role: 'presentation', legoId: 'S0001L01',
        text: "The Welsh for: 'to want', is:", purpose: 'cs190 test', requestedBy: 'test' }, deps)
      expect(out).toMatchObject({ source: 'spliced', legoLinked: true })
      expect(deps.humanIntro).not.toHaveBeenCalled()
      expect(deps.speak).not.toHaveBeenCalled()
      await expect(renderClip({ courseCode, role: 'presentation', legoId: 'S0001L01',
        text: "The Welsh for: 'to want', is:", wovenIntro: true, purpose: 'old fill', requestedBy: 'test' }, deps))
        .rejects.toMatchObject({ code: 'WOVEN_RETIRED' })
      for (const language of ['cym', 'cy', '', undefined]) {
        expect(isHumanVoiceSlotBlocked({ courseCode, role: 'presentation', language })).toBe(true)
      }
      for (const role of ['target1', 'target2']) {
        expect(isHumanVoiceSlotBlocked({ courseCode, role, language: 'cym' })).toBe(true)
      }
      expect(isHumanVoiceSlotBlocked({ courseCode, role: 'presentation', language: 'eng' })).toBe(false)
    })
  }
  it('does not open v1, Breton or Pennsylvania Dutch presentations', () => {
    for (const courseCode of ['cym_n_for_eng', 'cym_s_for_eng', 'bre_for_eng', 'pdc_for_eng']) {
      expect(isHumanVoiceSlotBlocked({ courseCode, role: 'presentation', language: 'eng' })).toBe(true)
    }
  })
})
