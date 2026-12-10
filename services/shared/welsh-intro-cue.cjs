'use strict'
// Tom 2026-12-10: English lead-in only. The player supplies the real Welsh clip.
const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng']
const cueText = known => `The Cymraeg for ${String(known).trim()} is…`
function validateCue(req, lego) {
  const fail = (code, message) => { throw Object.assign(new Error(message), { code, status: 400 }) }
  if (!COURSES.includes(req.courseCode) || req.role !== 'presentation' || !/^S\d{4}L\d{2}$/.test(req.legoId || '')) fail('WELSH_CUE_SCOPE', 'English-only Welsh v2 LEGO cue required')
  if (lego && lego.presentation_audio_id) fail('SLOT_FILLED', 'Intro already linked; preserve it')
  if (!lego || !lego.known_text) fail('NO_LEGO', 'LEGO with English words required')
  if (req.text !== cueText(lego.known_text)) fail('INTRO_TEXT_MISMATCH', `Expected ${cueText(lego.known_text)}`)
  return true
}
module.exports = { COURSES, cueText, validateCue }
