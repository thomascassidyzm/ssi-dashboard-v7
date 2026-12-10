import { describe, it, expect } from 'vitest'
import cue from './welsh-intro-cue.cjs'
import rv from './resolve-voice.cjs'
import standIn from './aran-clone-standin.cjs'
import policy from './voicing-policy.cjs'
import runner from '../../tools/course-copy/welsh-intro-cues.cjs'
describe('Tom emergency English-only Welsh v2 cues', () => {
  for (const courseCode of cue.COURSES) it(courseCode, async () => {
    const course = { course_code: courseCode, known_lang: 'eng', target_lang: 'cym' }
    const req = { courseCode, role: 'presentation', legoId: 'S1003L03', text: cue.cueText('as often as possible') }
    const lego = { known_text: 'as often as possible', target_text: 'mor aml â phosib' }
    expect(cue.validateCue(req, lego)).toBe(true)
    expect(() => cue.validateCue(req, { ...lego, presentation_audio_id: 'existing' })).toThrow('already linked')
    expect(() => cue.validateCue({ ...req, text: req.text + lego.target_text }, lego)).toThrow('Expected')
    expect(rv.resolveVoice({ course, role: 'presentation' }, null).voiceId).toBe(standIn.STANDIN_VOICE)
    expect(policy.checkRender({ course, role: 'presentation', language: 'eng', voiceId: standIn.STANDIN_VOICE, text: req.text }).allowed).toBe(true)
    let sent
    await runner.fillOne(courseCode, { legoId: req.legoId, knownText: lego.known_text }, async (path, body) => { sent = { path, body }; return { legoLinked: true } }, true)
    expect(sent.path).toBe('/api/audio/render')
    expect(sent.body).toMatchObject({ role: 'presentation', welshIntroCue: true, dryRun: false, text: req.text })
    expect(sent.body.text).not.toContain(lego.target_text)
  })
  it('rejects non-v2 and target-side requests', () => {
    for (const req of [{ courseCode: 'cym_n_for_eng', role: 'presentation' }, { courseCode: cue.COURSES[0], role: 'target1' }]) {
      expect(() => cue.validateCue({ ...req, legoId: 'S0001L01' }, { known_text: 'hello' })).toThrow()
    }
  })
})
