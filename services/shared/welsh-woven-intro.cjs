'use strict'

// Explicit repair mode, not a change to the whole-sentence booth policy.
// Reuses the existing four-piece audio assembly and fill-only presentation link.
const hi = require('./human-intro-splice.cjs')
const { ARAN_ENGLISH_PRO_CLONE } = require('./aran-clone-standin.cjs')
const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng']

async function buildWovenIntro(req, deps) {
  const seed = Number(/^S(\d{4})L\d+$/.exec(req.legoId || '')?.[1])
  if (!COURSES.includes(req.courseCode) || req.role !== 'presentation' || seed < 1003 || seed > 1668 || !Number.isInteger(seed)) {
    throw new hi.HumanIntroError('wovenIntro is limited to Welsh v2 presentation slots S1003–S1668', 400, 'WOVEN_SCOPE')
  }
  const lego = await deps.loadLego(req.courseCode, req.legoId)
  if (!lego) throw new hi.HumanIntroError('LEGO not found', 404, 'NO_LEGO')
  const table = { [req.courseCode]: { voiceId: 'human_aran_eng', fragment: 'The Cymraeg for', joiner: 'is', splice: true, withTarget: true } }
  const cfg = hi.humanIntroConfig(req.courseCode, table)
  const out = await hi.buildHumanIntro(req, {
    ...deps,
    table,
    loadLego: async () => lego,
    findTakes: async () => {
      // Carriers must be recorded human takes; the LEGO words must be the course PRO clone.
      // Separate lookups prevent a same-word carrier/LEGO collision from changing the carrier voice.
      const carriers = await deps.findTakes('human_aran_eng', [cfg.fragment, cfg.joiner])
      const out = new Map()
      for (const [key, clip] of carriers) if (clip.origin === 'human' && clip.voice_id === 'human_aran_eng') out.set(key, clip)
      return out
    },
    findEnglishTakes: async (text) => {
      const clips = await deps.findTakes(ARAN_ENGLISH_PRO_CLONE, [text])
      return new Map([...clips].filter(([, clip]) => clip.voice_id === ARAN_ENGLISH_PRO_CLONE))
    },
    // The result contains clone audio, so it must not be labelled a human recording.
    store: (args) => deps.store({ ...args, origin: 'tts' }),
  })
  return { ...out, source: out.source === 'human-spliced' ? 'woven-spliced' : out.source }
}

module.exports = { buildWovenIntro, COURSES }
