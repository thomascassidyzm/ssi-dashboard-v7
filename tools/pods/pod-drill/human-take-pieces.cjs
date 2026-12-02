#!/usr/bin/env node
'use strict'
/**
 * HUMAN-TAKE PIECES (job #865, Tom 2026-12-02: "can we look at editing the audio at the gaps - with a lot of skill to
 * create the pieces where necessary? ... end of sentence most of the time, but for long sentences we can make breaks at
 * natural pauses"). The North Welsh health pod is recorded by people (Catrin, Aran), one take per line, and played every
 * several-sentence line as one Drill chunk.
 *
 * WHY NOT silence-lines.cjs. That tool keeps the N-1 LONGEST pauses of a take and refuses when the sentence pause is not
 * 1.5x the longest other pause. A person breathes at a comma or a dash as long as at a full stop (Catrin, health SC01
 * F01-S01: 1.1 s at "phosib —", 0.86 s at "iawn."), so it refused 24 of the first 40 health turns.
 *
 * WHAT THIS DOES INSTEAD: TEXT ALIGNMENT. Every punctuation mark in the Welsh text (sentence end, comma, dash, colon,
 * semicolon, hesitation "…") sits at a share of the line's syllables; every pause the silence detector finds
 * (splice.py --gaps, the same detector and blip healing every pod cut uses) sits at a share of the take's speech time.
 * A monotonic alignment (dynamic programming) pairs marks with pauses: a mark may have no pause (read straight through),
 * a pause may have no mark (a breath), and each costs. A cut is made ONLY at a mark paired with a real pause that is
 * long enough, close to where the text says it is, and clearly closer than any other free pause. So no cut can land
 * inside a word: it is always inside a measured silence.
 *  - Sentence ends are cut wherever the pairing is sure; an unsure sentence end joins its two sentences into one piece.
 *  - A long sentence (over LONG_SYL syllables) is also broken at natural pauses: a sure Welsh pause at a comma, dash,
 *    colon or semicolon that has a matching mark in the English sentence at about the same place. The pieces are
 *    chosen to stay short without going tiny (choosePieces).
 *  - The English side is the line's own TTS take, cut with Cartesia's word timings at the matching word, inside the
 *    silence there when there is one (drill-cuts.cjs, the #181 rule).
 * Output: Drill span pieces in the player's DrillPiece shape, [welsh, english, welshTake, englishTake, welshSpan,
 * englishSpan, {kFor}], merged into ops/pod-drill/spans/<course>.json for the pod's rows only (other pods untouched);
 * wire-staging.cjs carries them to the app unchanged. Nothing is rendered and no database row is written.
 *
 *   set -a; . ~/ssi-restore/qa-copy.env; set +a
 *   POD_DRILL_OPS=$CS_SCRATCH/ops node tools/pods/pod-drill/whole-turns.mjs cym_n_for_eng --pod=health --write --known-clips
 *   POD_DRILL_OPS=$CS_SCRATCH/ops node tools/pods/pod-drill/human-take-pieces.cjs cym_n_for_eng --pod=health [--limit=N] [--write]
 * Without --write it prints the tally and writes the report beside the input. With --write it also merges the pieces
 * into ops/pod-drill/spans/<course>.json and keeps the report as ops/pod-drill-cuts/<course>.<pod>.human-pieces.json.
 * Measurement, not ear: a turn passing here has not been heard.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const { promisify } = require('util')
const execFileP = promisify(execFile)

const SPLICER = path.join(__dirname, '..', 'splice.py')
const POPTY = path.join(__dirname, '..', '..', '..')
const SPANS_DIR = path.join(POPTY, 'ops', 'pod-drill', 'spans')
const REPORT_DIR = path.join(POPTY, 'ops', 'pod-drill-cuts')

const LONG_SYL = 16        // a sentence longer than this may be broken at natural pauses
const MIN_PIECE_SYL = 4    // no clause piece shorter than this
const MIN_CUT_GAP = 0.15   // s: a clause pause shorter than this is not a place to cut
const MIN_END_GAP = 0.10   // s: a sentence-end pause (the detector's own floor): a quick reader's full stop
const MAX_DELTA = 0.15   // share: a cut's pause must sit this close to where the text puts the mark (speakers lengthen the word before a pause, so audio runs ~0.1 late)
const CLEAR = 0.04         // share: and this much closer than any pause left unpaired
const EN_PAIR_TOL = 0.12   // share of a sentence: a Welsh clause mark and its English partner
const KEEP_S = 0.2         // s of pause kept each side of a cut, at most half the pause
const LEAD_S = 0.15        // s of room tone kept before the first word and after the last
const RATE_RATIO = 1.6     // a piece of 4+ syllables runs at most this much faster or slower than its line
const MAX_RATE = 7.5       // syllables a second: no piece of a human reading is faster
const LEN_RATIO = 1.8      // a piece's English/Welsh length differs from its line's by at most this factor
const LONG_GAP_S = 2.5     // a pause this long is a retake or an edit, not a reading pause

/** Pure: rough syllables, vowel groups; good enough for a share of a line in Welsh and in English. */
const syllables = (t) => (String(t || '').toLowerCase().match(/[aeiouwyâêîôûŵŷáéíóúàèìòùäëïöü]+/g) || []).length
const isDash = (tok) => /^[—–-]+$/.test(tok)
const tokensOf = (text) => String(text || '').trim().split(/\s+/).filter(Boolean)

/**
 * Pure: the marks of a text. A mark sits after word-token i (never after the last). kind 'end' for . ! ? (the player's
 * sentence boundary), 'clause' for , ; : and a dash, 'hes' for a bare "…". share = syllables up to it / all syllables.
 * A dash written as its own token belongs to the word before it.
 */
const letters = (t) => (String(t || '').match(/[\p{L}\p{N}]/gu) || []).length
function marksOf (tokens) {
  // Where a mark sits: half syllables, half letters. Vowel-group syllables misjudge Welsh w/y; letters track a phonemic
  // spelling's length well; the blend is steadier than either on the health takes.
  const totS = tokens.reduce((n, t) => n + syllables(t), 0) || 1
  const totL = tokens.reduce((n, t) => n + letters(t), 0) || 1
  const out = []
  let accS = 0, accL = 0, acc = 0
  for (let i = 0; i < tokens.length - 1; i++) {
    const t = tokens[i]
    accS += syllables(t); accL += letters(t); acc = (accS / totS + accL / totL) / 2
    if (isDash(t)) continue
    const dashNext = isDash(tokens[i + 1])
    let kind = null
    if (/[.!?]["'”’)]*$/.test(t)) kind = 'end'
    else if (/[,;:]["'”’)]*$/.test(t) || /[,;:]…$/.test(t) || dashNext || /[—–]$/.test(t)) kind = 'clause'
    else if (/…$/.test(t)) kind = 'hes'
    if (!kind) continue
    out.push({ after: dashNext ? i + 1 : i, word: i, kind, share: acc })
  }
  return out
}

/** Pure: share of speech time before a moment, pauses taken out (silence-lines.cjs speechShare). */
function speechShare (at, s0, s1, gaps) {
  const total = s1 - s0 - gaps.reduce((n, [a, b]) => n + (b - a), 0)
  const before = at - s0 - gaps.reduce((n, [a, b]) => n + (b <= at ? b - a : 0), 0)
  return before / total
}

const SKIP_MARK = { end: 1.0, clause: 0.35, hes: 0.15 }
const skipGap = (d) => 0.2 + 1.5 * Math.min(d, 1)
const matchCost = (dx) => 8 * dx

/**
 * Pure: monotonic pairing of marks (share x) with pauses (share y, length d). Returns pair[i] = gap index or -1.
 */
function alignMarks (marks, gaps) {
  const M = marks.length, G = gaps.length
  const dp = Array.from({ length: M + 1 }, () => new Array(G + 1).fill(Infinity))
  const how = Array.from({ length: M + 1 }, () => new Array(G + 1).fill(null))
  dp[0][0] = 0
  for (let i = 0; i <= M; i++) {
    for (let j = 0; j <= G; j++) {
      const here = dp[i][j]
      if (!Number.isFinite(here)) continue
      if (i < M && here + SKIP_MARK[marks[i].kind] < dp[i + 1][j]) { dp[i + 1][j] = here + SKIP_MARK[marks[i].kind]; how[i + 1][j] = 'm' }
      if (j < G && here + skipGap(gaps[j].d) < dp[i][j + 1]) { dp[i][j + 1] = here + skipGap(gaps[j].d); how[i][j + 1] = 'g' }
      if (i < M && j < G) {
        const dx = Math.abs(marks[i].share - gaps[j].share)
        if (dx <= 0.2 && here + matchCost(dx) < dp[i + 1][j + 1]) { dp[i + 1][j + 1] = here + matchCost(dx); how[i + 1][j + 1] = 'x' }
      }
    }
  }
  const pair = new Array(M).fill(-1)
  let i = M, j = G
  while (i > 0 || j > 0) {
    const h = how[i][j]
    if (h === 'x') { pair[i - 1] = j - 1; i--; j-- } else if (h === 'm') i--; else j--
  }
  return pair
}

/**
 * Pure: which marks are sure places to cut (see header). Returns Map(mark index -> gap index).
 * Pass 1, by place: a mark paired with a pause long enough, near where the text puts it, and no rival pause (unpaired,
 * at least half as long) about as near. Pass 2, by count: between two sure cuts (or a line end), when the marks left and
 * the real pauses left are equal in number, they pair in order; a slow, emphatic opening drifts every share, but it
 * cannot change how many pauses the reader made.
 */
function sureCuts (marks, gaps, pair) {
  const used = new Set(pair.filter((j) => j >= 0))
  const sure = new Map()
  const minGap = (m) => (m.kind === 'end' ? MIN_END_GAP : MIN_CUT_GAP)
  marks.forEach((m, i) => {
    const j = pair[i]
    if (j < 0) return
    const g = gaps[j]
    if (g.d < minGap(m) || g.d > LONG_GAP_S) return
    const dx = Math.abs(m.share - g.share)
    if (dx > MAX_DELTA) return
    const rival = gaps.some((h, k) => k !== j && !used.has(k) && h.d >= Math.max(MIN_END_GAP, g.d / 2) && Math.abs(m.share - h.share) - dx < CLEAR)
    if (!rival) sure.set(i, j)
  })
  // Pass 2.
  const anchors = [...sure.entries()].sort((a, b) => a[0] - b[0])
  const edges = [[-1, -1], ...anchors, [marks.length, gaps.length]]
  for (let k = 0; k < edges.length - 1; k++) {
    const [i0, j0] = edges[k], [i1, j1] = edges[k + 1]
    const ms = []; for (let i = i0 + 1; i < i1; i++) if (marks[i].kind !== 'hes') ms.push(i)
    const gs = []; for (let j = j0 + 1; j < j1; j++) if (gaps[j].d >= MIN_CUT_GAP && gaps[j].d <= LONG_GAP_S) gs.push(j)
    if (!ms.length || ms.length !== gs.length) continue
    if (ms.some((i, n) => Math.abs(marks[i].share - gaps[gs[n]].share) > 0.25)) continue
    ms.forEach((i, n) => sure.set(i, gs[n]))
  }
  return sure
}

/** Pure: pair a sentence's Welsh clause cuts (share within the sentence) with its English clause marks. */
function pairClauses (wel, eng) {
  const out = []
  let from = 0
  for (const w of wel) {
    let best = -1
    for (let k = from; k < eng.length; k++) {
      const d = Math.abs(eng[k].share - w.share)
      if (d <= EN_PAIR_TOL && (best < 0 || d < Math.abs(eng[best].share - w.share))) best = k
    }
    if (best < 0) continue
    // a second Welsh mark nearer the same English mark wins it
    if (out.length && out[out.length - 1].e === best) {
      if (Math.abs(eng[best].share - w.share) < Math.abs(eng[best].share - out[out.length - 1].w.share)) out.pop(); else continue
    }
    out.push({ w, e: best })
    from = best
  }
  return out.map(({ w, e }) => ({ w, e: eng[e] }))
}

/**
 * Pure: which of a long sentence's paired cuts to use. Syllable counts of the stretches between candidate cuts in, the
 * chosen cut indexes out: every piece at least MIN_PIECE_SYL, pieces kept near LONG_SYL or under, fewest pieces that do it.
 */
function choosePieces (lens) {
  // lens[k] = syllables of stretch k; a cut may go between any two stretches.
  const n = lens.length
  const best = new Array(n + 1).fill(Infinity)
  const from = new Array(n + 1).fill(-1)
  best[0] = 0
  for (let e = 1; e <= n; e++) {
    for (let s = 0; s < e; s++) {
      if (!Number.isFinite(best[s])) continue
      const L = lens.slice(s, e).reduce((a, b) => a + b, 0)
      if (L < MIN_PIECE_SYL) continue
      const c = best[s] + 4 + (L > LONG_SYL ? (L - LONG_SYL) * 2 : 0)
      if (c < best[e]) { best[e] = c; from[e] = s }
    }
  }
  if (!Number.isFinite(best[n])) return []
  const cuts = []
  for (let e = n; e > 0; e = from[e]) if (from[e] > 0) cuts.push(from[e] - 1)
  return cuts.sort((a, b) => a - b)
}

/** Pure: a cut's time in a timed (TTS) take, after word k: inside the overlapping pause, else between the words. */
function ttsCut (timings, k, gaps) {
  const a = timings.ends[k] - 0.05, b = timings.starts[k + 1] + 0.05
  let best = null, bestOv = 0
  for (const g of gaps) {
    const ov = Math.min(g.b, b) - Math.max(g.a, a)
    if (ov > bestOv) { bestOv = ov; best = g }
  }
  if (best) return { a: best.a, b: best.b }
  const mid = (timings.ends[k] + timings.starts[k + 1]) / 2
  return { a: mid, b: mid }
}

/** Pure: piece spans in ms from cut pauses [{a,b}], the speech edges and the clip length. */
function spansFrom (cuts, s0, s1, dur) {
  const bounds = []
  let start = Math.max(0, s0 - LEAD_S)
  for (const c of cuts) {
    const keep = Math.min((c.b - c.a) / 2, KEEP_S)
    bounds.push([start, c.a + keep])
    start = c.b - keep
  }
  bounds.push([start, Math.min(dur, s1 + LEAD_S)])
  return bounds.map(([a, b]) => [Math.round(a * 1000), Math.round(b * 1000)])
}

const joinTokens = (toks) => toks.join(' ').replace(/\s+[—–-]+$/u, '').replace(/^[—–-]+\s+/u, '').replace(/^…\s*/u, '').trim()

/**
 * Pure: a reason the pieces cannot be right, or null. A cut in the wrong pause makes a piece say more or fewer words
 * than its text: it then runs far faster or slower than the line around it, or far longer or shorter than its English.
 * Each piece is judged against its own line (one reader, one pace; one TTS voice for the English).
 */
function piecesDisagree (pieces) {
  const dur = (sp) => (sp[1] - sp[0]) / 1000
  const syl = pieces.map((p) => Math.max(1, syllables(p.w)))
  const wd = pieces.map((p) => dur(p.wSpan)), ed = pieces.map((p) => dur(p.eSpan))
  const lineRate = syl.reduce((a, b) => a + b, 0) / wd.reduce((a, b) => a + b, 0)
  const lineRatio = ed.reduce((a, b) => a + b, 0) / wd.reduce((a, b) => a + b, 0)
  for (let k = 0; k < pieces.length; k++) {
    if (!(wd[k] > 0) || !(ed[k] > 0)) return 'empty_span'
    if (syl[k] / wd[k] > MAX_RATE) return 'piece_too_fast'
    if (syl[k] >= 4) { const r = syl[k] / wd[k] / lineRate; if (r > RATE_RATIO || r < 1 / RATE_RATIO) return 'rate_disagrees' }
    const q = ed[k] / wd[k] / lineRatio
    if ((wd[k] >= 0.8 || ed[k] >= 0.8) && (q > LEN_RATIO || q < 1 / LEN_RATIO)) return 'english_length_disagrees'
  }
  return null
}

/**
 * Pure apart from its inputs: the pieces of one line. welshTake / englishTake = splice.py --gaps output
 * ({dur, speech_start, speech_end, gaps:[[a,b]]}). Returns { ok, pieces:[{w, e, wSpan, eSpan, kind}], why, ... }.
 */
function planLine (card, welshTake, englishTake, opts = {}) {
  const wt = tokensOf(card.target)
  const et = tokensOf(card.known)
  const timings = card.knownWordTimings
  if (!timings || !Array.isArray(timings.words) || timings.words.length !== et.length || !Array.isArray(timings.starts)) {
    return { ok: false, why: `english_timings (${timings?.words?.length ?? 0} timed words, ${et.length} in text)` }
  }
  const s0 = welshTake.speech_start, s1 = welshTake.speech_end
  const rawGaps = welshTake.gaps.map(([a, b]) => [a, b])
  const gaps = rawGaps.map(([a, b]) => ({ a, b, d: b - a, share: speechShare((a + b) / 2, s0, s1, rawGaps) }))
  const marks = marksOf(wt)
  const pair = alignMarks(marks, gaps)
  const sure = sureCuts(marks, gaps, pair)
  const gapOf = (i) => gaps[sure.get(i)]

  // Sentences on both sides. The English must have as many sentences as the Welsh, else nothing is cut.
  const wEnds = marks.map((m, i) => ({ m, i })).filter(({ m }) => m.kind === 'end')
  const eMarks = marksOf(et)
  const eEnds = eMarks.filter((m) => m.kind === 'end')
  // Cut list: [{wAfter (token idx), eAfter, wCut:{a,b}, kind}]
  const cuts = []
  if (eEnds.length === wEnds.length) {
    wEnds.forEach(({ m, i }, s) => {
      if (sure.has(i)) cuts.push({ wAfter: m.after, eAfter: eEnds[s].after, wCut: gapOf(i), kind: 'sentence' })
    })
  } else {
    // The translator joined or split sentences: cut only at a sure Welsh sentence end with an English sentence end, or
    // the comma or dash the translator joined it with, at its place.
    const ps = pairClauses(wEnds.filter(({ i }) => sure.has(i)).map(({ m, i }) => ({ ...m, gi: i })), eMarks.filter((m) => m.kind !== 'hes'))
    for (const p of ps) cuts.push({ wAfter: p.w.after, eAfter: p.e.after, wCut: gapOf(p.w.gi), kind: 'sentence' })
    if (!cuts.length) return { ok: false, why: `sentence_count (welsh ${wEnds.length + 1}, english ${eEnds.length + 1})`, marks, pair: pair.map((j) => (j >= 0 ? rawGaps[j] : null)) }
  }
  // Long sentences: natural pauses with an English partner.
  // Each stretch between sentence cuts is one sentence on each side when it holds no other sentence end.
  const wBounds = [-1, ...cuts.map((c) => c.wAfter), wt.length - 1]
  const eBounds = [-1, ...cuts.map((c) => c.eAfter), et.length - 1]
  const sentenceCut = new Set(cuts.map((c) => c.wAfter))
  for (let s = 0; s < wBounds.length - 1; s++) {
    if (marks.some((m) => m.kind === 'end' && m.after > wBounds[s] && m.after < wBounds[s + 1])) continue
    const w0 = wBounds[s] + 1, w1 = wBounds[s + 1]
    const e0 = eBounds[s] + 1, e1 = eBounds[s + 1]
    const wTok = wt.slice(w0, w1 + 1), eTok = et.slice(e0, e1 + 1)
    const wSyl = wTok.reduce((n, t) => n + syllables(t), 0)
    if (opts.sentencesOnly || wSyl <= LONG_SYL) continue
    // the sentence must stand alone (both its ends cut, or the line's ends), else its clause shares mean nothing
    if ((s > 0 && !sentenceCut.has(wBounds[s])) || (s < wBounds.length - 2 && !sentenceCut.has(w1))) continue
    const local = (toks) => { const ms = marksOf(toks); return ms }
    const wl = local(wTok).filter((m) => m.kind === 'clause').map((m) => ({ ...m, gi: marks.findIndex((x) => x.after === m.after + w0) }))
      .filter((m) => m.gi >= 0 && sure.has(m.gi))
    const el = local(eTok).filter((m) => m.kind === 'clause' || m.kind === 'hes')
    const pairs = pairClauses(wl, el)
    if (!pairs.length) continue
    const lens = []
    let prev = -1
    for (const p of pairs) { lens.push(wTok.slice(prev + 1, p.w.after + 1).reduce((n, t) => n + syllables(t), 0)); prev = p.w.after }
    lens.push(wTok.slice(prev + 1).reduce((n, t) => n + syllables(t), 0))
    // the English stretches must not go tiny either
    for (const k of choosePieces(lens)) {
      const p = pairs[k]
      cuts.push({ wAfter: p.w.after + w0, eAfter: p.e.after + e0, wCut: gapOf(p.w.gi), kind: 'pause' })
    }
  }
  cuts.sort((x, y) => x.wAfter - y.wAfter)
  if (!cuts.length) return { ok: false, why: 'no_sure_cut', marks, pair: pair.map((j) => (j >= 0 ? rawGaps[j] : null)) }
  for (let k = 1; k < cuts.length; k++) if (!(cuts[k].eAfter > cuts[k - 1].eAfter) || !(cuts[k].wCut.a > cuts[k - 1].wCut.b - 1e-6)) return { ok: false, why: 'cuts_out_of_order' }

  // English cut times from the word timings, inside its pause where there is one.
  const eg = englishTake.gaps.map(([a, b]) => ({ a, b }))
  const eCuts = cuts.map((c) => ttsCut(timings, c.eAfter, eg))
  for (let k = 1; k < eCuts.length; k++) if (!(eCuts[k].a > eCuts[k - 1].b - 1e-6)) return { ok: false, why: 'english_cuts_out_of_order' }

  // A click or breath after the last word (or before the first) moves the detector's speech edge past a long silence:
  // a pause the text has no place for, lying wholly past where speech must end, is the real edge.
  let w0 = s0, w1 = s1
  gaps.forEach((g, j) => { if (!pair.includes(j) && g.d >= 0.5 && g.share >= 0.97) w1 = Math.min(w1, g.a) })
  gaps.forEach((g, j) => { if (!pair.includes(j) && g.d >= 0.5 && g.share <= 0.03) w0 = Math.max(w0, g.b) })
  const wSpans = spansFrom(cuts.map((c) => c.wCut), w0, w1, welshTake.dur)
  const eS0 = Math.min(englishTake.speech_start, timings.starts[0]), eS1 = Math.max(englishTake.speech_end, timings.ends[timings.ends.length - 1])
  const eSpans = spansFrom(eCuts, eS0, eS1, englishTake.dur)
  const pieces = []
  let wp = 0, ep = 0
  cuts.forEach((c, k) => {
    pieces.push({ w: joinTokens(wt.slice(wp, c.wAfter + 1)), e: joinTokens(et.slice(ep, c.eAfter + 1)), kind: c.kind })
    wp = c.wAfter + 1; ep = c.eAfter + 1
  })
  pieces.push({ w: joinTokens(wt.slice(wp)), e: joinTokens(et.slice(ep)), kind: 'end' })
  pieces.forEach((p, k) => { p.wSpan = wSpans[k]; p.eSpan = eSpans[k] })
  if (pieces.some((p) => !/[\p{L}\p{N}]/u.test(p.w) || !/[\p{L}\p{N}]/u.test(p.e))) return { ok: false, why: 'empty_piece' }
  const bad = piecesDisagree(pieces)
  if (bad) {
    // A clause cut in the wrong pause shows here first: try the line again with its sentence cuts alone.
    if (!opts.sentencesOnly && cuts.some((c) => c.kind === 'pause')) return planLine(card, welshTake, englishTake, { sentencesOnly: true })
    return { ok: false, why: bad, pieces }
  }
  return { ok: true, pieces, marks: marks.length, gaps: gaps.length }
}

module.exports = { piecesDisagree, syllables, marksOf, alignMarks, sureCuts, pairClauses, choosePieces, spansFrom, planLine, speechShare }
if (require.main !== module) return

const argv = process.argv.slice(2)
const opt = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true] }))
const course = argv.find((a) => !a.startsWith('--'))
const pod = opt.pod
if (!course || !pod) { console.error('usage: human-take-pieces.cjs <course> --pod=<slug> [--limit=N] [--only=<row id>] [--write]'); process.exit(64) }
const OPS = process.env.POD_DRILL_OPS || REPORT_DIR
const input = JSON.parse(fs.readFileSync(path.join(OPS, `${course}.whole-turns.json`), 'utf8'))
if (input.pod !== `${course}:${pod}`) { console.error(`${OPS}/${course}.whole-turns.json is for ${input.pod}, not ${course}:${pod}: run whole-turns.mjs --pod=${pod} first`); process.exit(65) }
let cards = input.cards.filter((c) => c.targetOrigin === 'human')
if (opt.only) cards = cards.filter((c) => c.id === opt.only)
if (opt.limit) cards = cards.slice(0, Number(opt.limit))
const scratch = process.env.CS_SCRATCH || os.tmpdir()
const cache = path.join(scratch, 'pod-clips')
fs.mkdirSync(cache, { recursive: true })

async function fetchClip (ref) {
  const f = path.join(cache, `${ref}.mp3`)
  if (fs.existsSync(f) && fs.statSync(f).size > 500) return f
  await execFileP('curl', ['-sL', '--fail', '--max-time', '60', '-o', f, `https://saysomethingin.app/api/audio/${ref}`])
  if (!fs.existsSync(f) || fs.statSync(f).size < 500) throw new Error(`clip too small: ${ref}`)
  return f
}
const gapsOf = async (f) => JSON.parse((await execFileP('python3', [SPLICER, f, '2', path.join(scratch, 'x'), '--gaps'])).stdout)

async function handle (c) {
  const row = { id: c.id, scene: c.scene, speaker: c.speaker, target: c.target, known: c.known, targetAudioId: c.targetAudioId, knownAudioId: c.knownAudioId }
  if (!c.targetAudioId) return { ...row, verdict: 'whole', why: 'no_target_take' }
  if (!c.knownAudioId) return { ...row, verdict: 'whole', why: 'no_known_take' }
  const [wt, et] = await Promise.all([gapsOf(await fetchClip(c.targetAudioId)), gapsOf(await fetchClip(c.knownAudioId))])
  const r = planLine(c, wt, et)
  if (!r.ok) return { ...row, verdict: 'whole', why: r.why, detail: r.pieces || r.pair || null }
  return { ...row, verdict: 'cut', pieces: r.pieces }
}

;(async () => {
  const out = []
  let next = 0
  await Promise.all(Array.from({ length: Number(opt.conc || 4) }, async () => {
    while (next < cards.length) {
      const c = cards[next++]
      try { out.push(await handle(c)) } catch (e) { out.push({ id: c.id, target: c.target, verdict: 'whole', why: `error:${String(e.message).slice(0, 120)}` }) }
    }
  }))
  out.sort((a, b) => a.id.localeCompare(b.id))
  const tally = {}
  for (const r of out) { const k = r.verdict === 'cut' ? 'cut' : String(r.why).replace(/ \(.*$/, '').replace(/^error.*/, 'error'); tally[k] = (tally[k] || 0) + 1 }
  const pieces = out.flatMap((r) => r.pieces || [])
  const summary = { turns: out.length, cut: tally.cut || 0, pieces: pieces.length, atSentenceEnds: pieces.filter((p) => p.kind === 'sentence').length, atNaturalPauses: pieces.filter((p) => p.kind === 'pause').length, tally }
  console.log(JSON.stringify(summary, null, 1))
  const report = { course, pod: `${course}:${pod}`, tool: 'tools/pods/pod-drill/human-take-pieces.cjs (#865)', summary, turns: out }
  const reportPath = path.join(opt.write ? REPORT_DIR : OPS, `${course}.${pod}.human-pieces.json`)
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 1) + '\n')
  console.log(`report: ${reportPath}`)
  if (!opt.write) return
  // Merge into the course's span pieces: this pod's rows replaced, every other row kept byte for byte.
  const spansPath = path.join(SPANS_DIR, `${course}.json`)
  const spans = JSON.parse(fs.readFileSync(spansPath, 'utf8'))
  const prefix = `${course}:${pod}:`
  const turns = Object.fromEntries(Object.entries(spans.turns).filter(([id]) => !id.startsWith(prefix)))
  for (const r of out.filter((x) => x.verdict === 'cut')) {
    turns[r.id] = r.pieces.map((p) => [p.w, p.e, r.targetAudioId, r.knownAudioId, p.wSpan, p.eSpan, { kFor: r.knownAudioId }])
  }
  const sorted = Object.fromEntries(Object.entries(turns).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
  const { piecesJson } = require('./pieces/pieces-format.cjs')
  const head = { course, note: `${spans.note} Plus human-take pieces of other pods, cut at text-aligned pauses by tools/pods/pod-drill/human-take-pieces.cjs (job #865).`.replace(/( Plus human-take pieces.*\(job #865\)\.)+/, ' Plus human-take pieces of other pods, cut at text-aligned pauses by tools/pods/pod-drill/human-take-pieces.cjs (job #865).') }
  fs.writeFileSync(spansPath, piecesJson(head, sorted))
  console.log(`spans: ${spansPath} (${Object.keys(sorted).length} turns, ${out.filter((x) => x.verdict === 'cut').length} for ${prefix})`)
})().catch((e) => { console.error(e); process.exit(1) })
