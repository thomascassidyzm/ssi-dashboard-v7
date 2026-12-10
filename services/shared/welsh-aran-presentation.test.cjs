import { describe, it, expect, vi } from 'vitest'
import { renderClip } from './audio-render-entry.cjs'
import { isHumanVoiceSlotBlocked } from './human-voice-courses.cjs'
import { resolveVoice } from './resolve-voice.cjs'
import { selectProvider } from './tts-provider-policy.cjs'
import { ARAN_ENGLISH_PRO_CLONE as ARAN } from './aran-clone-standin.cjs'
import { resolvePresentationVoiceId } from '../phases/presentation-author.cjs'
import { checkRender } from './voicing-policy.cjs'
import { parallelEach } from '../../tools/course-copy/course-complete-fill.cjs'
const CHARLOTTE = 'cartesia_71a7ad14-091c-4e8e-a314-022ece01c121'

describe('Tom cs190 correction: Welsh intros are Aran', () => {
  for (const courseCode of ['cym_n_for_eng', 'cym_s_for_eng', 'cym_nv2_for_eng', 'cym_sv2_for_eng']) {
    it(`${courseCode}: resolver, author, provider and render policy agree`, () => {
      const course = { course_code: courseCode, known_lang: 'eng', target_lang: 'cym' }
      expect(resolveVoice({ course, role: 'presentation' }, null).voiceId).toBe(ARAN)
      expect(resolvePresentationVoiceId(course)).toBe(ARAN)
      expect(selectProvider({ courseCode, role: 'presentation', language: 'eng', voiceId: ARAN, explicitProvider: 'cartesia' }).provider).toBe('cartesia')
      expect(() => selectProvider({ courseCode, role: 'presentation', language: 'eng', voiceId: CHARLOTTE, explicitProvider: 'cartesia' })).toThrow(/Human-voice/)
      expect(checkRender({ course, role: 'presentation', language: 'eng', voiceId: ARAN, text: 'The Cymraeg for interesting is' }).allowed).toBe(true)
      expect(checkRender({ course, role: 'presentation', language: 'eng', voiceId: CHARLOTTE, text: 'The Welsh for' }).allowed).toBe(false)
      expect(isHumanVoiceSlotBlocked({ courseCode, role: 'presentation', language: 'cym' })).toBe(true)
      expect(isHumanVoiceSlotBlocked({ courseCode, role: 'target1', language: 'cym' })).toBe(true)
    })
  }
  it('the normal and explicit woven v2 request reach the Aran builder before resolving TTS', async () => {
    const deps = { humanIntro: vi.fn(async () => ({ ok: true, source: 'woven-spliced-clone', legoLinked: true })), resolve: vi.fn() }
    for (const wovenIntro of [false, true]) {
      expect(await renderClip({ courseCode: 'cym_nv2_for_eng', role: 'presentation', legoId: 'S0001L01', text: 'intro', wovenIntro, purpose: 'test', requestedBy: 'test' }, deps)).toMatchObject({ source: 'woven-spliced-clone' })
    }
    expect(deps.resolve).not.toHaveBeenCalled()
  })
  it('parallel batches visit every item once, without exceeding their concurrency', async () => {
    let active = 0, peak = 0; const seen = []
    await parallelEach([1,2,3,4,5,6,7], 3, async (n) => {
      active++; peak = Math.max(peak, active)
      await new Promise(r => setTimeout(r, 2)); seen.push(n); active--
    })
    expect(peak).toBe(3); expect(seen.sort()).toEqual([1,2,3,4,5,6,7])
    await expect(parallelEach([1], 0, async () => {})).rejects.toThrow(/concurrency/)
  })
})

describe('Aran woven fallback', () => {
  it('renders only the missing English, keeps human carriers and Welsh, and labels mixed audio synthetic', async () => {
    const { buildWovenIntro } = await import('./welsh-woven-intro.cjs')
    const { normalizeForAudio } = await import('./text-normalize.cjs')
    let made = false
    const clip = (id, text, voice_id = 'human_aran_eng', origin = 'human') => ({ id, text, voice_id, origin, s3_key: id })
    const deps = {
      loadLego: async () => ({ lego_id: 'S0001L01', known_text: 'interesting', target_text: 'diddorol', target1_audio_id: 'welsh', presentation_audio_id: null }),
      findIntro: async () => null,
      findTakes: async (voice, texts) => new Map(texts.flatMap(text => {
        if (voice === 'human_aran_eng' && ['The Cymraeg for', 'is'].includes(text)) return [[normalizeForAudio(text), clip(text, text)]]
        if (voice === ARAN && made) return [[normalizeForAudio(text), clip('clone', text, ARAN, 'tts')]]
        return []
      })),
      renderEnglish: vi.fn(async () => { made = true; return { charsSpent: 11 } }),
      loadClip: async () => clip('welsh', 'diddorol', 'human_aran_cym_n'),
      fetchObject: async () => Buffer.alloc(2), decode: async () => new Float32Array(2),
      join: () => ({ pcm: new Float32Array(2) }), encode: () => Buffer.alloc(2),
      master: async () => ({ buffer: Buffer.alloc(2), durationMs: 1000 }),
      store: vi.fn(async () => ({ audioId: 'made', s3Key: 'made' })), linkFill: async () => ({ linked: true }),
    }
    const out = await buildWovenIntro({ courseCode: 'cym_nv2_for_eng', role: 'presentation', legoId: 'S0001L01' }, deps)
    expect(deps.renderEnglish).toHaveBeenCalledWith('interesting')
    expect(out).toMatchObject({ source: 'woven-spliced-clone', charsSpent: 11, legoLinked: true })
    expect(deps.store.mock.calls[0][0].origin).toBe('tts')
    expect(out.pieces.map(p => p.kind)).toEqual(['fragment','x','joiner','target'])
  })
})

it('uses the second real Welsh take when the first is a different utterance', async () => {
  const { buildWovenIntro } = await import('./welsh-woven-intro.cjs')
  const { normalizeForAudio } = await import('./text-normalize.cjs')
  const out = await buildWovenIntro({ courseCode: 'cym_nv2_for_eng', role: 'presentation', legoId: 'S0001L01', dryRun: true }, {
    loadLego: async () => ({ known_text: 'they are', target_text: 'ydyn nhw', target1_audio_id: 'question', target2_audio_id: 'statement', presentation_audio_id: null }),
    loadClip: async id => ({ id, text: id === 'question' ? 'ydyn nhw?' : 'ydyn nhw', origin: 'human', s3_key: id }),
    findIntro: async () => null,
    findTakes: async (voice, texts) => new Map(texts.map(text => [normalizeForAudio(text), { id: text, text, voice_id: voice, origin: 'human', s3_key: text }])),
  })
  expect(out.pieces.find(p => p.kind === 'target').audioId).toBe('statement')
})
