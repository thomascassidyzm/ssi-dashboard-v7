/**
 * Replace-mode write order for one LEGO and its practice (link 5e, eng_v5_for_ita S0004L01).
 *
 * The debut_keeps_practice guard (database, job #912) refuses a LEGO update that switches is_new ON while the LEGO has
 * no real practice. Through Supabase every call is its own transaction, so the seed-complete route's old order —
 * upsert the LEGO (is_new: true), THEN write its phrases — is refused whenever the row already exists as a NON-debut
 * with no practice (e.g. a seed whose LEGO was a reused duplicate before this rebuild): DEBUT_WITHOUT_PRACTICE, 500.
 *
 * Narrow fix, guard untouched: only in that one case the LEGO is written with its PRIOR is_new (false), the phrases
 * go in, and is_new is switched on last — the guard then sees real practice and passes, as it judges every write.
 * Every other case keeps the old single upsert exactly.
 *
 * NOT ATOMIC (each call is its own transaction, like the rest of this route). The states a failure can leave:
 *   - LEGO upsert fails      → nothing of this LEGO changed (throws; same as before).
 *   - phrase write fails     → LEGO texts updated, is_new still its prior false, phrases partial/old. No debut is
 *                              left empty (the guard's concern); the seed is half-written exactly as a phrase failure
 *                              left it before this change. The error names the state; a resubmit replaces it.
 *   - finalise (is_new) fails→ LEGO + new phrases written, is_new still false: the debut is not yet live. The error
 *                              names the LEGO; a resubmit (replace=1) finishes it. The guard may itself be the refusal
 *                              (phrases not counting as real practice) — that is reported, never bypassed.
 */
async function writeLegoWithPractice(supabase, { legoRow, isDuplicate, priorIsNew, writePhrases, eventId, legoId }) {
  const wantNew = !isDuplicate
  const staged = wantNew && priorIsNew === false // existing non-debut row becoming a debut
  const { error: legoError } = await supabase.from('course_legos')
    .upsert({ ...legoRow, is_new: staged ? false : wantNew }, { onConflict: 'course_code,seed_number,lego_index' })
  if (legoError) throw new Error(`LEGO insert failed: ${legoError.message}`)
  if (isDuplicate) return { staged: false }
  try {
    await writePhrases()
  } catch (e) {
    if (staged) e.message += ` — ${legoId} left a non-debut (is_new false, its prior state) with partial practice; resubmit with replace=1`
    throw e
  }
  if (staged) {
    const { error: finErr } = await supabase.from('course_legos')
      .update({ is_new: true, last_edit_event_id: eventId })
      .eq('course_code', legoRow.course_code).eq('seed_number', legoRow.seed_number).eq('lego_index', legoRow.lego_index)
    if (finErr) throw new Error(`LEGO debut finalise failed: ${finErr.message} — ${legoId} written with its practice but still is_new false; resubmit with replace=1`)
  }
  return { staged }
}

module.exports = { writeLegoWithPractice }
