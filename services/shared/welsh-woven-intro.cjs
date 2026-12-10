'use strict'

// STITCHED WELSH v2 INTROS (cs #87·AT, generalised by cs #115·AT as the fill step of Popty's course-completeness stage):
// "The Cymraeg for" + <English LEGO> + "is" + <Welsh LEGO>, from recordings that already exist. The carriers are Aran's
// recorded human takes; the English LEGO is Aran's own take when one exists, else his PRO clone's known clip (the
// completeness fill renders that first, through the one render route); the Welsh is the LEGO's human target1 take.
// Fill-only: Aran's whole-sentence take (#587) still replaces a stitched intro when it lands — make before break.
const hi = require('./human-intro-splice.cjs')
const { ARAN_ENGLISH_PRO_CLONE } = require('./aran-clone-standin.cjs')
const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng']
const HUMAN = 'human_aran_eng'

async function buildWovenIntro(req, deps) {
  if (!COURSES.includes(req.courseCode) || req.role !== 'presentation' || !/^S\d{4}L\d+$/.test(req.legoId || '')) {
    throw new hi.HumanIntroError('wovenIntro is limited to Welsh v2 presentation slots', 400, 'WOVEN_SCOPE')
  }
  let lego = await deps.loadLego(req.courseCode, req.legoId)
  if (!lego) throw new hi.HumanIntroError('LEGO not found', 404, 'NO_LEGO')
  // Either existing Welsh seat may supply the exact human take. Never strip a
  // question mark to make a question recording pass for a statement.
  if (!lego.presentation_audio_id && lego.target2_audio_id) {
    const first = lego.target1_audio_id ? await deps.loadClip(lego.target1_audio_id) : null
    if (hi.targetWaitReason(first, lego)) {
      const second = await deps.loadClip(lego.target2_audio_id)
      const alternative = { ...lego, target1_audio_id: lego.target2_audio_id }
      if (!hi.targetWaitReason(second, alternative)) lego = alternative
    }
  }
  const table = { [req.courseCode]: { voiceId: HUMAN, fragment: 'The Cymraeg for', joiner: 'is', splice: true, withTarget: true } }
  const cfg = hi.humanIntroConfig(req.courseCode, table)
  let usedClone = false
  let charsSpent = 0
  const out = await hi.buildHumanIntro(req, {
    ...deps,
    table,
    loadLego: async () => lego,
    findTakes: async () => {
      // Carriers must be recorded human takes, looked up apart from the LEGO words so a same-word LEGO can't swap voice.
      const carriers = await deps.findTakes(HUMAN, [cfg.fragment, cfg.joiner])
      const m = new Map()
      for (const [key, clip] of carriers) if (clip.origin === 'human' && clip.voice_id === HUMAN) m.set(key, clip)
      return m
    },
    findEnglishTakes: async (text) => {
      const human = new Map([...await deps.findTakes(HUMAN, [text])].filter(([, c]) => c.origin === 'human' && c.voice_id === HUMAN))
      if (human.size) return human
      const clone = new Map([...await deps.findTakes(ARAN_ENGLISH_PRO_CLONE, [text])].filter(([, c]) => c.voice_id === ARAN_ENGLISH_PRO_CLONE))
      if (clone.size) { usedClone = true; return clone }
      // Tom cs190: fill missing English in Aran PRO through the normal chain.
      if (!req.dryRun && deps.renderEnglish) {
        const rendered = await deps.renderEnglish(text)
        charsSpent += rendered.charsSpent || 0
        const made = new Map([...await deps.findTakes(ARAN_ENGLISH_PRO_CLONE, [text])].filter(([, c]) => c.voice_id === ARAN_ENGLISH_PRO_CLONE))
        if (made.size) usedClone = true
        return made
      }
      return clone
    },
    // A stitch holding clone audio must not be labelled a human recording.
    store: (args) => deps.store({ ...args, origin: usedClone ? 'tts' : 'human' }),
  })
  return { ...out, charsSpent: (out.charsSpent || 0) + charsSpent, source: out.source === 'human-spliced' ? (usedClone ? 'woven-spliced-clone' : 'woven-spliced') : out.source }
}

module.exports = { buildWovenIntro, COURSES }
