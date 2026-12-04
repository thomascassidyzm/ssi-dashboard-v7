/**
 * boothNextStep.js — where › and auto-advance go after a REDO.
 *
 * THE DEFECT (Aran, 2026-12-04 12:29 UK, cs #934, /r/human_aran_cym_n?track=rerecord&batch=1):
 * "when I go back to do a recording that had a problem with it - showing in red - it then carries
 * me on to the next green one, so I end up doing unnecessary re-recordings - it should only move
 * me through the red ones." A line he has stood on this session stays in the reading flow once it
 * is saved (#757, so ‹ can reach it), and › / auto-advance stepped ONE line along that flow — so
 * from a red line he had gone back to, the next step was the green line after it.
 *
 * THE RULE: a step from a line that is NOT fresh (it was red, or already saved/uploading — he went
 * back to it) lands only on a line still owed a take, never on a saved (green) or uploading
 * (orange) one:
 *   1. the next red line after it, then any red line before it (the run wraps, like Jump);
 *   2. when no red line is left, the next not-recorded line after it, then any before it;
 *   3. nothing owed anywhere: -1 (› reads Done).
 * A step from a FRESH line (not recorded yet) is the reading flow exactly as before — this module
 * answers null and the caller keeps its own one-line-on step. Jump (J) and Back (‹) are untouched.
 *
 * Pure: no Vue, no DOM, no I/O.
 */

/**
 * @param {Array<'red'|'empty'|'saved'>} owed  per line: refused (red), not recorded yet (empty),
 *        or settled — saved on the server or still uploading (saved). Index-aligned with the lines.
 * @param {number} i  the line being stepped from
 * @returns {number|null} the line to open, -1 for nothing owed, or null for "fresh line: use the flow"
 */
export function nextStepAfterRedo(owed, i) {
  if (!Array.isArray(owed) || !(i >= 0) || i >= owed.length) return null
  if (owed[i] === 'empty') return null
  const n = owed.length
  const scan = (want) => {
    for (let k = i + 1; k < n; k++) if (owed[k] === want) return k
    for (let k = 0; k < i; k++) if (owed[k] === want) return k
    return -1
  }
  const red = scan('red')
  if (red !== -1) return red
  return scan('empty')
}
