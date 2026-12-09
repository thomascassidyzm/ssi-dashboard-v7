/**
 * TEXT-MISMATCH WARNING ON THE ONE AUDIO ROUTE (cs #484·AQ; Kai 2026-12-07 13:57Z: "It could be a warning to a worker,
 * rather than a ban."). On 7 Dec a helper script paid for a render whose words did not match its row (cs #380·AQ / #436·AQ).
 *
 * A WARNING, NEVER A REFUSAL: nothing here throws, refuses, or changes what is rendered, linked or stored. The route only
 * ECHOES `textMismatch` — in the dry-run answer (so a worker sees it before the one-shot spend), in the real answer, and in
 * the render's edit-log detail (shared/audio-write-log.cjs).
 *
 * The STORED text for the slot is:
 *   - a re-record (replaceAudioId): the course_audio row's own text;
 *   - a target/known render naming legoId: that course_legos row's target_text / known_text;
 *   - a target/known render naming no slot: no single row — the course is asked whether ANY lego/phrase/seed holds these
 *     words on that side; none = kind 'no_row' (the clip would be filed under words no row plays).
 * Not checked: trials, adopts, pod lines, presentation intros and shared narration (welcome/encouragement/instruction) —
 * their words are not a course row's text.
 *
 * kind:
 *   'mismatch'     the requested text differs from the stored text
 *   'no_row'       no row of the course holds the requested text on that side (stored: null)
 *   'spoken_hint'  the text matches; a DELIBERATE spoken form is sent to the provider instead — the caller's spokenText or
 *                  the course's pronunciation override (canon A24: hints go on the TTS input, stored text unchanged). Not a
 *                  mismatch. A seat's gender form is the route's own prep (render-gender-prep.cjs, echoed as genderPrep)
 *                  and is not reported here.
 */

const pronunciation = require('./pronunciation-overrides.cjs')

/** Texts compare after Unicode NFC, trimming and collapsing whitespace — nothing else (case and punctuation count). */
function norm(t) {
  return String(t == null ? '' : t).normalize('NFC').replace(/\s+/g, ' ').trim()
}

const sameText = (a, b) => norm(a) === norm(b)

/**
 * Pure. { stored, requested, found = true, spoken, via, slot } → the warning, or null when there is nothing to say.
 *   found: false = no row holds the slot's words (kind 'no_row')
 *   spoken/via: a deliberate spoken form and where it came from ('spokenText' | 'pronunciation_override')
 */
function textMismatch({ stored, requested, found = true, spoken = null, via = null, slot = null }) {
  const where = slot ? { slot } : {}
  if (!found) {
    return { kind: 'no_row', stored: null, requested, ...where,
      warning: 'no row of this course holds these words on this side — check the text before spending' }
  }
  if (stored == null) return null
  const hint = spoken != null && !sameText(spoken, requested) ? { spoken, ...(via ? { via } : {}) } : {}
  if (!sameText(stored, requested)) {
    return { kind: 'mismatch', stored, requested, ...hint, ...where,
      warning: 'requested text differs from the stored row text — check it before spending (renders are one-shot)' }
  }
  if (hint.spoken != null) return { kind: 'spoken_hint', stored, requested, ...hint, ...where }
  return null
}

const SLOT_ROLES = new Set(['target1', 'target2', 'known'])

/**
 * The warning for one validated render request, or null. Never throws: a failed lookup answers
 * { kind: 'unchecked', reason } so the caller still gets its render, and knows the check did not run.
 * deps.loadClip(audioId) → course_audio row (re-records)
 * deps.slotText({ courseCode, role, legoId, text }) → { found, stored, slot } | null (target/known renders)
 */
async function textMismatchFor(req, input, deps) {
  try {
    if (req.trial || req.adoptS3Key || req.padLeadIn || req.acceptReplacement || req.podSentenceId) return null
    if (req.replaceAudioId) {
      if (!deps.loadClip) return null
      const row = await deps.loadClip(req.replaceAudioId)
      if (!row || row.course_code !== req.courseCode) return null   // the re-record refuses this itself
      const explicit = input && input.spokenText ? String(input.spokenText) : null
      const override = explicit ? null : (pronunciation.spokenFor({ courseCode: req.courseCode, text: req.text }) || null)
      return textMismatch({ stored: row.text, requested: req.text, spoken: explicit || override,
        via: explicit ? 'spokenText' : override ? 'pronunciation_override' : null, slot: `course_audio ${row.id}` })
    }
    if (!SLOT_ROLES.has(req.role) || !req.text || !deps.slotText) return null
    const s = await deps.slotText({ courseCode: req.courseCode, role: req.role, legoId: req.legoId, text: req.text })
    if (!s) return null
    return textMismatch({ stored: s.stored, requested: req.text, found: s.found, slot: s.slot || null })
  } catch (e) {
    return { kind: 'unchecked', reason: String((e && e.message) || e).slice(0, 200) }
  }
}

module.exports = { textMismatch, textMismatchFor, sameText, norm }
