'use strict'
/**
 * sentence-joins.cjs — where a line's sentences begin and end, when its text cannot say so (cs #149, 2026-12-31).
 *
 * Thai writes no full stops, so drill-cuts.cjs and splice-sentence-clips.cjs both read a Thai line as ONE sentence.
 * A line that has several sentence clips today would then be recorded, switched, and play whole, and nobody would be
 * told. This file gives those lines their sentences, read and agreed by a person beforehand.
 *
 * THE FILE is `joins.json` in the pod's own evidence folder, beside switch-plan.json, and is found there, never named
 * on a command line or in a request, so cut, plan and splice cannot be given different ones:
 *   { "podId": "tha_for_eng:pod-1-new-voices",
 *     "lines": { "<row id>": ["first sentence", "second sentence"] },
 *     "whole": { "<row id>": "the line's exact text" } }
 *
 * It must name EVERY line of the pod, each once: in `lines`, or in `whole` for a line meant to play as one. So a line
 * nobody looked at, or whose text has changed since, stops the tool. So does a `whole` line whose own text shows several
 * sentences: marking it whole would stop its clips coming back. A file is never partly used.
 * A held Thai copy with no file is refused too. Any other pod with no file behaves exactly as before.
 * Held copies only: pod-1 with a joins.json is refused.
 */
const fs = require('fs')
const { sentencesOf } = require('./drill-cuts.cjs')

const NEEDS_JOINS = new Set(['tha']) // languages whose text cannot show its own sentences

const tokens = (s) => String(s || '').split(/\s+/).filter(Boolean)

/**
 * Pure: why these pieces cannot be this text's sentences, or null. They must be its own whitespace words, in order:
 * cut reads the take's timings word by word, so a join inside a word has no time to cut at.
 */
function joinProblem (text, pieces) {
  if (!Array.isArray(pieces) || pieces.length < 2) return 'needs two or more sentences'
  if (pieces.some((p) => typeof p !== 'string' || !p.trim() || p !== p.trim())) return 'a sentence is empty or has spaces round it'
  const a = tokens(text); const b = pieces.flatMap(tokens)
  if (a.join('') !== b.join('')) return 'the sentences do not add up to the line'
  if (a.length !== b.length || a.some((w, i) => w !== b[i])) return 'a join falls inside a word'
  return null
}

/** Pure: Map(row id → sentences) for the pod's rows ({id, target_text}); throws on anything that does not fit. */
function readJoins (data, podId, rows) {
  const [course, slug] = String(podId).split(':')
  if (!data) {
    if (slug !== 'pod-1' && NEEDS_JOINS.has(course.split('_')[0])) throw new Error(`${podId} has no joins.json: its text cannot show where sentences end, so every several-sentence line would play whole`)
    return new Map()
  }
  if (slug === 'pod-1') throw new Error(`joins.json is for a held copy only, not ${podId}`)
  if (data.podId !== podId) throw new Error(`joins.json is for ${data.podId}, not ${podId}`)
  const lines = Object.entries(data.lines || {})
  if (!lines.length) throw new Error('joins.json has no lines')
  const textOf = new Map(rows.map((r) => [r.id, r.target_text]))
  const wrong = []
  for (const [id, pieces] of lines) {
    const why = textOf.has(id) ? joinProblem(textOf.get(id), pieces) : 'no such line in this pod'
    if (why) wrong.push(`${id}: ${why}`)
  }
  const whole = Object.entries(data.whole || {})
  const split = new Set(lines.map(([id]) => id)); const wholeIds = new Set(whole.map(([id]) => id))
  for (const [id, text] of whole) {
    if (split.has(id)) wrong.push(`${id}: in both lines and whole`)
    else if (!textOf.has(id)) wrong.push(`${id}: no such line in this pod`)
    else if (!String(text || '').trim() || text !== textOf.get(id)) wrong.push(`${id}: its text is not what it was marked whole from`)
    else if (sentencesOf(text).length > 1) wrong.push(`${id}: marked whole, but its text shows ${sentencesOf(text).length} sentences`)
  }
  for (const id of textOf.keys()) if (!split.has(id) && !wholeIds.has(id)) wrong.push(`${id}: not in the file`)
  if (wrong.length) throw new Error(`joins.json does not fit the pod, nothing done: ${wrong.join('; ')}`)
  return new Map([...lines, ...whole.map(([id, text]) => [id, [text.trim()]])])
}

const loadJoins = (file, podId, rows) => readJoins(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null, podId, rows)

/** Pure: Map(line number → sentence clips it has today), from {line: count} or from saved rows with sentence_audio_ids. */
function clipCounts (data) {
  const pairs = Array.isArray(data)
    ? data.map((r) => {
      if (!Number.isInteger(r.global_order) || !('sentence_audio_ids' in r)) throw new Error('--clips-today rows need global_order and sentence_audio_ids')
      return [r.global_order, (r.sentence_audio_ids || []).filter(Boolean).length]
    })
    : Object.entries(data || {}).map(([g, n]) => [Number(g), n])
  if (!pairs.length || pairs.some(([g, n]) => !Number.isInteger(g) || !Number.isInteger(n))) throw new Error('--clips-today: not a list of lines and clip counts')
  return new Map(pairs)
}

/**
 * Pure: every planned line that has several sentence clips today and would play whole after the switch.
 * A wording save on the copy empties a line's clips, so "today" is the larger of the saved live count and the copy's own.
 */
function wentWhole (rows, planRows, today, whyOf = () => null) {
  const planned = new Map(planRows.map((p) => [p.id, p]))
  const count = (ids) => (ids || []).filter(Boolean).length
  const list = []
  for (const r of rows) {
    const p = planned.get(r.id); if (!p) continue // not switchable: listed in switch-left.json
    const had = Math.max(today.get(r.global_order) || 0, count(r.sentence_audio_ids))
    const will = count('sentence_audio_ids' in p.after ? p.after.sentence_audio_ids : r.sentence_audio_ids)
    if (had >= 2 && will < 2) list.push({ g: r.global_order, id: r.id, clipsToday: had, why: whyOf(r), text: r.target_text })
  }
  return list
}

module.exports = { joinProblem, readJoins, loadJoins, clipCounts, wentWhole }
