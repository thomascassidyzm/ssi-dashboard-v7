/**
 * A COURSE'S VOICES — Tom's audio model (2026-09-26 ~22:00Z):
 *
 *   "we're going to need 1 voice for every known language in a course - this
 *    will be played at 1.0x speed in the app - / and 1 target male and 1 target
 *    female for the target language which will be played at a slower speed by
 *    the app / SET ON A TARGET VOICE BASIS / as a configuration - per specific
 *    course / this would mean we only ever need to record the same voice but we
 *    slow it down, by ear, at the point of previewing/testing courses"
 *
 * The store is the one that already exists: courses.voice_config.voices —
 * slots `known`, `target1`, `target2` (plus `presentation`, the intro voice,
 * which is a known-language voice and plays at 1.0x like `known`). This adds
 * ONE field to each target slot:
 *
 *   voices.target1.playbackSpeed = 0.85   // the rate the APP plays this voice
 *
 * A course with a playbackSpeed on either target slot is on APP-PLAYED SPEED:
 * the learning app applies it at playback (ssi-learning-app, toSimpleRounds
 * computeCycleSpeed), and every render for the course is made at 1.0 — the
 * speed is never baked into audio, so a voice is recorded once and re-tuned by
 * ear with no re-render. Courses without it keep their baked `settings.speed`
 * exactly as before (their existing clips are already slowed; re-rendering
 * them to un-bake would be spend nobody asked for).
 *
 * Default when unset: null — the app keeps the speed curve it plays today, so
 * nothing changes audibly until Tom tunes a voice by ear.
 */

const TARGET_SLOTS = ['target1', 'target2']
/** Slots the app plays at 1.0x, always: the learner's own language. */
const KNOWN_SPEED = 1.0
/** The app clamps playback to this floor; a config below it would not be honoured. */
const MIN_PLAYBACK_SPEED = 0.7

function voicesOf(voiceConfig) {
  const vc = voiceConfig || {}
  return vc.voices || vc
}

function slotVoiceId(v) {
  if (!v) return null
  return typeof v === 'string' ? v : (v.voiceId || null)
}

/** The rate the app plays one target slot at, or null (app default curve). */
function playbackSpeedFor(voiceConfig, slot) {
  if (!TARGET_SLOTS.includes(slot)) return slot === 'known' || slot === 'presentation' ? KNOWN_SPEED : null
  const v = voicesOf(voiceConfig)[slot]
  const s = v && typeof v === 'object' ? v.playbackSpeed : undefined
  return typeof s === 'number' && Number.isFinite(s) ? s : null
}

/** True when the app, not the audio, carries this course's target speed. */
function isAppPlayedSpeed(voiceConfig) {
  return TARGET_SLOTS.some(slot => playbackSpeedFor(voiceConfig, slot) != null)
}

/**
 * The speed a RENDER for this slot is made at. On app-played speed: 1.0 for
 * every slot, always — the one rule that keeps speed out of the audio. Else the
 * legacy per-slot `settings.speed` (what phase8 has always passed).
 */
function renderSpeedFor(voiceConfig, role) {
  if (isAppPlayedSpeed(voiceConfig)) return 1.0
  const v = voicesOf(voiceConfig)[role]
  return (v && typeof v === 'object' && v.settings && v.settings.speed) || 1.0
}

/**
 * The course's voices in Tom's shape, with what is wrong with them. A course
 * has exactly ONE known voice, ONE target female and ONE target male.
 *
 * @returns {{ known, targetFemale, targetMale, errors: string[] }}
 *   known/targetFemale/targetMale = { slot, voiceId, gender, playbackSpeed }
 */
function courseVoiceShape(voiceConfig) {
  const voices = voicesOf(voiceConfig)
  const errors = []
  const known = voices.known ? { slot: 'known', voiceId: slotVoiceId(voices.known), gender: voices.known.gender || null, playbackSpeed: KNOWN_SPEED } : null
  if (!known || !known.voiceId) errors.push('no known voice')
  // Kai's two-known-voice design (eng_for_hin, 2026-09-23) lives in known.byGender;
  // Tom's model is one known voice. Reported, never rewritten here.
  if (voices.known && voices.known.byGender && Object.keys(voices.known.byGender).length > 1) {
    errors.push('more than one known voice (known.byGender)')
  }
  const targets = TARGET_SLOTS.map(slot => {
    const v = voices[slot]
    return v ? { slot, voiceId: slotVoiceId(v), gender: (typeof v === 'object' && v.gender) || null, playbackSpeed: playbackSpeedFor(voiceConfig, slot) } : null
  }).filter(Boolean)
  const byGender = g => targets.filter(t => t.gender === g)
  const targetFemale = byGender('f')[0] || null
  const targetMale = byGender('m')[0] || null
  if (byGender('f').length !== 1) errors.push(`${byGender('f').length} target female voices (want exactly 1)`)
  if (byGender('m').length !== 1) errors.push(`${byGender('m').length} target male voices (want exactly 1)`)
  for (const t of targets) {
    if (!t.voiceId) errors.push(`${t.slot} has no voiceId`)
    if (t.playbackSpeed != null && (t.playbackSpeed < MIN_PLAYBACK_SPEED || t.playbackSpeed > 1.0)) {
      errors.push(`${t.slot} playbackSpeed ${t.playbackSpeed} outside [${MIN_PLAYBACK_SPEED}, 1.0]`)
    }
  }
  return { known, targetFemale, targetMale, errors }
}

/**
 * Set a target slot's playback speed on a voice_config, returning a NEW config
 * (the caller writes it). Refuses a known slot — known always plays at 1.0.
 */
function withPlaybackSpeed(voiceConfig, slot, speed) {
  if (!TARGET_SLOTS.includes(slot)) throw new Error(`playbackSpeed is per TARGET voice; ${slot} always plays at ${KNOWN_SPEED}x`)
  if (!(typeof speed === 'number' && speed >= MIN_PLAYBACK_SPEED && speed <= 1.0)) {
    throw new Error(`playbackSpeed must be a number in [${MIN_PLAYBACK_SPEED}, 1.0], got ${speed}`)
  }
  const vc = JSON.parse(JSON.stringify(voiceConfig || {}))
  const voices = vc.voices || vc
  if (!voices[slot] || typeof voices[slot] !== 'object') throw new Error(`course has no ${slot} voice to set a speed on`)
  voices[slot].playbackSpeed = speed
  return vc
}

/**
 * THE CAST VOICE'S OWN ELEVENLABS SETTINGS (Kai 2026-10-28, job #76·AA): deu_at target1 is cast as Tamara on
 * ElevenLabs v4 Turbo at stability 1.0 — the settings of the 737 clips Kai approved by ear (trial jobs #23/#47·AA).
 * Until this, a COURSE render dropped them: phase8's render route sent no model and no stability, so every course
 * clip came out eleven_multilingual_v2 at 0.5 whatever the cast said.
 *
 * Read from the slot's own `settings` in voice_config: `model` (an ElevenLabs model id from the same allow-list the
 * trial lane uses), `stability`, `similarityBoost` (0..1). Only what the config SAYS comes back, so a course whose
 * config names none of them renders exactly as before (generateElevenLabs' own defaults: multilingual_v2, 0.5, 0.75).
 * A model off the allow-list throws: a typo in a cast must not quietly fall back to another model.
 *
 * @param {object} voice  one slot of voice_config.voices (e.g. voices.target1)
 * @returns {{ modelId?: string, stability?: number, similarityBoost?: number }}
 */
function elevenLabsCastSettings(voice) {
  const s = (voice && typeof voice === 'object' && voice.settings) || {}
  const out = {}
  if (s.model != null) {
    const { ELEVENLABS_TRIAL_MODELS } = require('./audio-trial-mode.cjs')
    const m = String(s.model)
    if (!ELEVENLABS_TRIAL_MODELS.includes(m)) throw new Error(`voice_config names ElevenLabs model "${m}" — not one of ${ELEVENLABS_TRIAL_MODELS.join(', ')}; fix the cast, nothing is rendered on a guessed model`)
    out.modelId = m
  }
  for (const [key, to] of [['stability', 'stability'], ['similarityBoost', 'similarityBoost']]) {
    if (s[key] == null) continue
    const n = Number(s[key])
    if (!Number.isFinite(n) || n < 0 || n > 1) throw new Error(`voice_config settings.${key} must be between 0 and 1, got ${s[key]}`)
    out[to] = n
  }
  return out
}

/**
 * The cast settings for ONE item of a role fill pass (job #28, deu_ch target2, Kai 2026-11-02): phase8 /generate's
 * ElevenLabs arm sent no model and no stability, so a whole-course fill rendered the cast voice on
 * eleven_multilingual_v2 at 0.5 — the wrong sound AND ~2x the credits of the eleven_v4_turbo the cast names.
 * The settings apply only when the voice being rendered IS the slot's cast voice; any other voice keeps the house defaults.
 * A slot with two known voices (`byGender`) casts both: the second one takes its own entry's settings, else the slot's (cs #479).
 *
 * @param {object} slotVoice  voice_config.voices[role]
 * @param {string} renderingVoiceId  the voice the item renders in, bare or provider-prefixed
 */
function elevenLabsSlotSettings(slotVoice, renderingVoiceId) {
  const bare = (v) => String(v || '').replace(/^elevenlabs_/, '')
  if (!slotVoice || typeof slotVoice !== 'object' || !renderingVoiceId) return {}
  if (bare(slotVoice.voiceId) === bare(renderingVoiceId)) return elevenLabsCastSettings(slotVoice)
  const second = Object.values(slotVoice.byGender || {}).find((v) => v && bare(v.voiceId) === bare(renderingVoiceId))
  return second ? elevenLabsCastSettings(second.settings ? second : slotVoice) : {}
}

module.exports = {
  elevenLabsCastSettings,
  elevenLabsSlotSettings,
  TARGET_SLOTS,
  KNOWN_SPEED,
  MIN_PLAYBACK_SPEED,
  playbackSpeedFor,
  isAppPlayedSpeed,
  renderSpeedFor,
  courseVoiceShape,
  withPlaybackSpeed,
}
