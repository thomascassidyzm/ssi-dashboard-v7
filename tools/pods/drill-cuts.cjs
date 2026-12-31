'use strict'
/**
 * drill-cuts.cjs — where to cut a pod turn's ONE recorded take into its Drill units.
 *
 * Tom's rulings: a pod turn is recorded ONCE and its Drill clips are cut from that
 * same take, never rendered separately (r-2026-09-30-pods-record-one-take-per-turn);
 * German Drill cuts made this way from the Nico + Viktoria takes were approved by ear
 * (r-2026-10-08-german-pods-drill-cuts-from-nico, the #181 recut).
 *
 * THE #181 RULE. Cut points are anchored on the provider's own WORD TIMINGS
 * (Cartesia returns them with every render; they are stored on
 * course_audio.word_timings). For each unit boundary — the gap between the last word
 * of one unit and the first word of the next — the cut goes in the detected silence
 * that overlaps that word gap most, at the silence's midpoint. The splicer's older
 * "N-1 longest silences" guess is NOT trusted: on the German takes (#173) it put cuts
 * at comma pauses longer than the sentence pause and refused 10 of 15 multi-sentence
 * turns. A boundary with no detected silence falls back to the midpoint of the word
 * gap itself and is flagged, so the seam gate downstream can judge it.
 *
 * WHAT A UNIT IS HERE: one SENTENCE, split by the player's own boundary regex
 * (POD_SENTENCE_BOUNDARY in podSentenceSplit.ts). #181 also cut sentences over 3.2 s
 * at commas and joined one-word sentences to a neighbour; neither is done here,
 * because the app pairs each Drill unit with an English sentence BY INDEX and files
 * learner progress under the per-row unit count (switch-pod-clip-pointers.cjs), so a
 * German unit with no English counterpart would hand the learner a card with the
 * wrong or no translation. See docs/DECISIONS.md, 2026-10-08.
 *
 * Piece windows reproduce tools/pods/splice.py exactly (the splicer the approved clips
 * were made with): cut at the chosen point, keep PAD of pause either side, FADE in/out.
 */

/** The player's sentence boundary (podSentenceSplit.ts POD_SENTENCE_BOUNDARY). */
const BOUNDARY = /(?<=[.!?])\s+/
// splice.py's constants — keep in step with it.
const EDGE = 0.15      // ignore silence this close to the clip's own ends
const MERGE_S = 0.07   // gaps closer than this are one gap split by a blip
const PAD = 0.05       // pause kept either side of a cut
const FADE = 0.015     // fade in/out on every piece
// How far either side of the word gap a silence may sit and still count as overlapping it.
const SLACK_S = 0.05
// How far outside the gap between the two timed words a cut may sit and still count as between them.
const WORD_TOL = 0.02

const sentencesOf = (text) => String(text || '').split(BOUNDARY).map((s) => s.trim()).filter(Boolean)
const tokens = (s) => String(s || '').split(/\s+/).filter(Boolean)

/** Pure: splice.py's interior-gap list from its healed silence runs (time order). */
function interiorGaps (healed, dur) {
  const merged = []
  for (const [a, b] of healed) {
    if (!(a > EDGE && b < dur - EDGE)) continue
    if (merged.length && a - merged[merged.length - 1][1] < MERGE_S) merged[merged.length - 1][1] = b
    else merged.push([a, b])
  }
  return merged
}

/**
 * Pure: which detected silence a cut after word k belongs in — the one overlapping the
 * gap between word k's end and word k+1's start most. -1 when none overlaps.
 */
function gapForBoundary (timings, k, gaps) {
  const a = timings.ends[k] - SLACK_S
  const b = timings.starts[k + 1] + SLACK_S
  let best = -1, bestOv = 0
  gaps.forEach(([s, e], i) => {
    const ov = Math.min(e, b) - Math.max(s, a)
    if (ov > bestOv) { bestOv = ov; best = i }
  })
  return best
}

/**
 * Pure: the per-sentence word spans of a turn, read against the take's word timings.
 * The words Cartesia timed must be the turn's own whitespace tokens, one for one;
 * anything else means the timings describe different words and a cut would be a guess.
 */
function sentenceSpans (text, timings, sents = sentencesOf(text)) {
  const words = (timings && timings.words) || []
  const total = sents.reduce((n, s) => n + tokens(s).length, 0)
  if (words.length !== total) return { ok: false, reason: `timings have ${words.length} words, text has ${total}` }
  const spans = []
  let w = 0
  for (const s of sents) {
    const n = tokens(s).length
    spans.push({ text: s, w0: w, w1: w + n - 1 })
    w += n
  }
  return { ok: true, spans }
}

/**
 * Pure: a take's timings as the text's own whitespace words: { ok, timings } or { ok:false, reason }.
 * Cartesia times Thai one LETTER at a time (24 of 24 saved Thai clips, 2026-12-31), so the letters are put back into
 * words: first letter's start to last letter's end. Spaces and punctuation are ignored, whether timed or not. Every
 * letter must match the text in order, and no timed unit may cover two words; otherwise the line is refused.
 * Used where a person gave the sentences. Timings already per word come back untouched.
 */
function timingsByWord (text, timings) {
  const bare = (w) => String(w || '').normalize('NFC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu, '')
  const units = (timings && timings.words) || []
  const words = tokens(text)
  if (units.length === words.length && words.every((w, i) => bare(w) === bare(units[i]))) return { ok: true, timings }
  const out = { ...timings, words: [], starts: [], ends: [] }
  let u = 0
  const skip = () => { while (u < units.length && !bare(units[u])) u++ }
  for (const [i, word] of words.entries()) {
    const want = bare(word)
    if (!want) return { ok: false, reason: `word ${i + 1} "${word}" has no letters to time` }
    let got = ''; let first = -1; let last = -1
    while (got.length < want.length) {
      skip()
      if (u >= units.length) break
      if (first < 0) first = u
      last = u; got += bare(units[u++])
    }
    if (got !== want) return { ok: false, reason: `timed letters for word ${i + 1} are "${got}", the text has "${word}"` }
    if (![timings.starts[first], timings.ends[last]].every(Number.isFinite)) return { ok: false, reason: `word ${i + 1} "${word}" has no time` }
    out.words.push(word); out.starts.push(timings.starts[first]); out.ends.push(timings.ends[last])
  }
  skip()
  if (u < units.length) return { ok: false, reason: `timings go on after the text ends, at "${units[u]}"` }
  return { ok: true, timings: out }
}

/**
 * Pure: the cut plan for one take. `gaps` = interiorGaps(...) of the take.
 * `sents` = the turn's sentences where its text cannot show them (Thai): sentence-joins.cjs, already checked.
 * Returns { ok, units:[{text,w0,w1}], cuts:[{after:k, at, gap|null, source}] } or { ok:false, reason }.
 */
function planCuts (text, timings, gaps, sents = sentencesOf(text)) {
  const sp = sentenceSpans(text, timings, sents)
  if (!sp.ok) return sp
  const cuts = []
  for (let i = 0; i < sp.spans.length - 1; i++) {
    const k = sp.spans[i].w1
    const gi = gapForBoundary(timings, k, gaps)
    if (gi >= 0) {
      const [s, e] = gaps[gi]
      cuts.push({ after: k, at: (s + e) / 2, gap: [s, e], source: 'silence' })
    } else {
      cuts.push({ after: k, at: (timings.ends[k] + timings.starts[k + 1]) / 2, gap: null, source: 'word-gap' })
    }
  }
  for (let i = 1; i < cuts.length; i++) {
    if (!(cuts[i].at > cuts[i - 1].at)) return { ok: false, reason: `cuts out of order at boundary ${i}` }
  }
  return { ok: true, units: sp.spans, cuts }
}

/**
 * Pure: for a 'word-gap' cut (no pause long enough for splice.py), the quietest frame in the word gap.
 * `frames` = [{t, db}] RMS levels over the take; looks within SLACK_S of the gap between the two words.
 * Returns the cut with `at` moved there and `db` recorded, or unchanged when no frame falls in the window.
 */
function settleWordGapCut (cut, timings, frames) {
  if (cut.source !== 'word-gap') return cut
  const a = timings.ends[cut.after] - SLACK_S, b = timings.starts[cut.after + 1] + SLACK_S
  let best = null
  for (const f of frames) if (f.t >= a && f.t <= b && (!best || f.db < best.db)) best = f
  return best ? { ...cut, at: best.t, db: best.db } : cut
}

/**
 * Pure: splice.py's piece windows for a list of cut points over a clip of `dur` seconds. `pads[i]` overrides the
 * pause kept either side of cut i — 0 for a word-gap cut, where there is no pause to keep and PAD would reach
 * into the neighbouring word.
 */
function pieceWindows (cutTimes, dur, pads = []) {
  const bounds = [0, ...cutTimes, dur]
  const pad = (j) => (pads[j] ?? PAD)
  const out = []
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = Math.max(0, bounds[i] - (i ? pad(i - 1) : 0))
    const end = Math.min(dur, bounds[i + 1] + (i + 1 < bounds.length - 1 ? pad(i) : 0))
    out.push({ start, end })
  }
  return out
}

/** The ffmpeg arguments splice.py uses to write one piece. */
function ffmpegPieceArgs (src, { start, end }, out) {
  return ['-y', '-v', 'error', '-i', src, '-ss', start.toFixed(3), '-to', end.toFixed(3), '-af',
    `afade=t=in:st=${start.toFixed(3)}:d=${FADE},afade=t=out:st=${(end - FADE).toFixed(3)}:d=${FADE}`,
    '-c:a', 'libmp3lame', '-b:a', '96k', out]
}

/** Pure: the take's word timings re-based onto a piece cut from it (so Drill can light words). */
function pieceTimings (timings, unit, window) {
  const idx = []
  for (let k = unit.w0; k <= unit.w1; k++) idx.push(k)
  const r = (x) => Math.round(Math.max(0, x - window.start) * 1000) / 1000
  return { source: timings.source || 'cartesia', cutFrom: 'take', words: idx.map((k) => timings.words[k]), starts: idx.map((k) => r(timings.starts[k])), ends: idx.map((k) => r(timings.ends[k])) }
}

/**
 * Pure: the measured pause at every sentence join of a planned take (cs #149, #528's rule of 30 Dec 2026).
 * `healed` = splice.py's unbroken quiet runs, NOT interiorGaps: that merges runs up to 70 ms of sound apart, and a cut
 * at the middle of such a gap can sit on the consonant between them. A join is clean when the cut and the PAD kept
 * either side of it lie inside one quiet run AND the cut falls between the two words: the hush before a final k, t or p
 * is quiet too, and a cut there leaves the consonant on the wrong side (review #376). `pause` is that run's length in
 * seconds, 0 when the cut is in no run. `why` (null = clean) is 'word-gap', 'tight' or 'inside-word'.
 */
function joinPauses (cuts, healed, timings) {
  const EPS = 0.001
  return cuts.map((c) => {
    const run = healed.find(([a, b]) => a - EPS <= c.at && c.at <= b + EPS)
    const pause = run ? Math.round((run[1] - run[0]) * 1000) / 1000 : 0
    const words = [timings.ends[c.after], timings.starts[c.after + 1]]
    const padded = !!run && c.at - PAD >= run[0] - EPS && c.at + PAD <= run[1] + EPS
    const between = c.at >= words[0] - WORD_TOL && c.at <= words[1] + WORD_TOL
    const why = c.source !== 'silence' ? 'word-gap' : !padded ? 'tight' : !between ? 'inside-word' : null
    return { after: c.after, at: Math.round(c.at * 1000) / 1000, pause, source: c.source, words, why, clean: why === null }
  })
}

/**
 * Pure: why a line of cuts.json may not be filed or used (null = fine). cut() never writes such a line, so this only
 * catches a file from before the pause check, or one changed since.
 */
function uncleanCut (e) {
  if (e.refused) return e.pieces.length ? 'refused, but has pieces' : null
  const n = e.sentences.length
  if (n < 2) return null
  if (!Array.isArray(e.joins) || e.joins.length !== n - 1) return 'pauses never measured'
  if (!e.joins.every((j) => j.clean === true)) return 'a join is not clean'
  if (e.pieces.length !== n) return `${e.pieces.length} pieces for ${n} sentences`
  return e.pieces.every((p) => p.seamOk === true) ? null : 'a cut edge is not quiet'
}

module.exports = { joinPauses, uncleanCut, settleWordGapCut, BOUNDARY, EDGE, MERGE_S, PAD, FADE, sentencesOf, interiorGaps, gapForBoundary, sentenceSpans, timingsByWord, planCuts, pieceWindows, ffmpegPieceArgs, pieceTimings }
