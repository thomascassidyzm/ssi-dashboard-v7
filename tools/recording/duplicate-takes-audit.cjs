#!/usr/bin/env node
/**
 * duplicate-takes-audit.cjs — HOW OFTEN DOES A BOOTH ASK A READER FOR WORDS THEY HAVE ALREADY
 * RECORDED? (cs #627·AQ, Aran 7 Dec 2026: "It's worrying that we're asking for multiple recordings
 * - that has significant potential cost implications for us.")
 *
 * READ ONLY, and through Popty's own signed routes only (tools/agent-admin/call.cjs, takes:read):
 *   GET /api/recording/take-review/<voice>?course=<c>  every take of the voice filed under the course
 *                                                     (text, role, time, revision, open re-record want)
 *   GET /api/recording/voice/<voice>/rerecord         the re-record card as the booth draws it
 *                                                     (read-only, not a booth arrival)
 * No database connection, no booth GET that counts an arrival, no write of any kind.
 *
 * Two counts per voice, words compared the way the booth compares them (spokenWordsKey: case,
 * punctuation, '?' and apostrophe shapes ignored; 'n vs yn kept apart by rule):
 *   (a) ASKED NOW, ALREADY HELD: re-record card lines whose exact words this voice already has a
 *       stored take of, in ANY course of the language (the booth's own "recorded" test is
 *       language-wide by words: take-selection.cjs isLineRecorded).
 *   (b) DUPLICATE TAKES: stored takes of words this voice had already recorded, by the time of the
 *       later take, in the window. A later take is "asked on purpose" when an earlier one still
 *       carries a re-record want (the grant route); otherwise it is unasked. Re-takes swapped into the
 *       same clip row (revision > 1) are counted apart: they are the grant route working as designed.
 *
 * Reader pace (minutes per take) is measured, not assumed: the median gap between a voice's
 * consecutive takes inside one sitting (gaps under SITTING_GAP_MS).
 *
 * Usage:
 *   node tools/recording/duplicate-takes-audit.cjs [--since 2026-11-07] [--voices a,b] [--courses c,d]
 * Writes the full list as evidence (tools/lib/evidence-path.cjs) and prints the summary as JSON.
 */
'use strict'

const path = require('path')
const fs = require('fs')
const { execFileSync } = require('child_process')
const { spokenWordsKey } = require('../../services/shared/spoken-words.cjs')

const AGENT = 'duplicate-takes-audit'
const DEFAULT_VOICES = ['human_aran_cym_n', 'human_aran_eng', 'human_catrinlliar_cym_n', 'human_catrinlliar_eng', 'human_dan_cym_s', 'human_eleri_cym_s']
const DEFAULT_COURSES = ['cym_n_for_eng', 'cym_nv2_for_eng', 'cym_s_for_eng', 'cym_sv2_for_eng']
const SITTING_GAP_MS = 5 * 60 * 1000
const SAME_SITTING_MS = 30 * 60 * 1000

const t = (x) => new Date(x).getTime()

/**
 * Every later take of words the voice had already recorded. `takes` are take-review items
 * ({audioId, text, role, recordedAt, courseCode, flagged, otherWant, revision}).
 * @returns {object[]} one row per duplicate take, with the take it repeats and why it was asked
 */
function duplicateTakes(takes, { since = null } = {}) {
  const byKey = new Map()
  for (const tk of takes) {
    const k = spokenWordsKey(tk.text)
    if (!k) continue
    if (!byKey.has(k)) byKey.set(k, [])
    byKey.get(k).push(tk)
  }
  const out = []
  for (const [key, group] of byKey) {
    if (group.length < 2) continue
    group.sort((a, b) => t(a.recordedAt) - t(b.recordedAt) || String(a.audioId).localeCompare(String(b.audioId)))
    for (let i = 1; i < group.length; i++) {
      const later = group[i]
      if (since && t(later.recordedAt) < t(since)) continue
      const earlier = group.slice(0, i)
      const first = earlier[0]
      const wanted = earlier.some((e) => e.flagged || e.otherWant)
      const gapMs = t(later.recordedAt) - t(earlier[earlier.length - 1].recordedAt)
      out.push({
        key,
        audioId: later.audioId,
        text: later.text,
        courseCode: later.courseCode,
        role: later.role,
        recordedAt: later.recordedAt,
        repeats: { audioId: first.audioId, courseCode: first.courseCode, role: first.role, recordedAt: first.recordedAt, text: first.text },
        asked: wanted ? 'on_purpose' : 'unasked',
        sameSitting: gapMs < SAME_SITTING_MS,
        crossCourse: earlier.every((e) => e.courseCode !== later.courseCode),
        crossRole: earlier.every((e) => e.role !== later.role),
      })
    }
  }
  return out.sort((a, b) => t(a.recordedAt) - t(b.recordedAt))
}

/** Re-record card items whose exact words this voice already holds a take of. */
function asksAlreadyHeld(items, takes) {
  const held = new Map()
  for (const tk of takes) {
    const k = spokenWordsKey(tk.text)
    if (k && !held.has(k)) held.set(k, tk)
  }
  return (items || []).filter((it) => held.has(spokenWordsKey(it.text)))
    .map((it) => ({ lineId: it.lineId, why: it.why, text: it.text, heldBy: held.get(spokenWordsKey(it.text)).audioId }))
}

/** Median gap between consecutive takes inside one sitting, in ms (null with too few takes). */
function readerPaceMs(takes) {
  const times = takes.map((x) => t(x.recordedAt)).filter(Number.isFinite).sort((a, b) => a - b)
  const gaps = []
  for (let i = 1; i < times.length; i++) {
    const g = times[i] - times[i - 1]
    if (g > 0 && g < SITTING_GAP_MS) gaps.push(g)
  }
  if (gaps.length < 5) return null
  gaps.sort((a, b) => a - b)
  return gaps[Math.floor(gaps.length / 2)]
}

function summarise(voiceId, takes, dups, held, rerecord) {
  const pace = readerPaceMs(takes)
  const unasked = dups.filter((d) => d.asked === 'unasked')
  return {
    voiceId,
    takes: takes.length,
    reswapped: takes.filter((x) => Number(x.revision || 1) > 1).length,
    duplicates: dups.length,
    unasked: unasked.length,
    unaskedSameSitting: unasked.filter((d) => d.sameSitting).length,
    unaskedCrossCourse: unasked.filter((d) => d.crossCourse).length,
    unaskedCrossRole: unasked.filter((d) => d.crossRole).length,
    onPurpose: dups.length - unasked.length,
    paceSeconds: pace == null ? null : Math.round(pace / 1000),
    unaskedMinutes: pace == null ? null : Math.round((unasked.length * pace) / 60000),
    rerecordCard: rerecord ? rerecord.total : null,
    rerecordAlreadyHeld: held.length,
  }
}

// call.cjs ends with process.exit, which cuts a PIPED stdout short at 64 KB; a file gets it whole.
function callRoute(route) {
  const tmp = path.join(require('os').tmpdir(), `dup-audit-${process.pid}-${Date.now()}.json`)
  const fd = fs.openSync(tmp, 'w')
  try {
    execFileSync('node', [path.join(__dirname, '../agent-admin/call.cjs'), '--agent', AGENT, 'GET', route], { stdio: ['ignore', fd, 'pipe'] })
  } finally { fs.closeSync(fd) }
  try { return JSON.parse(fs.readFileSync(tmp, 'utf8')) } finally { fs.unlinkSync(tmp) }
}

function argOf(name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

function main() {
  const since = argOf('since', new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10))
  const voices = argOf('voices', DEFAULT_VOICES.join(',')).split(',').filter(Boolean)
  const courses = argOf('courses', DEFAULT_COURSES.join(',')).split(',').filter(Boolean)
  const report = { since, courses, voices: [], duplicates: {}, alreadyHeld: {} }
  for (const voiceId of voices) {
    const takes = []
    for (const c of courses) {
      const list = callRoute(`/api/recording/take-review/${voiceId}?course=${c}`)
      for (const it of list.items || []) takes.push({ ...it, courseCode: c })
    }
    let rerecord = null
    try { rerecord = callRoute(`/api/recording/voice/${voiceId}/rerecord`) } catch (e) { rerecord = null }
    const dups = duplicateTakes(takes, { since })
    const held = asksAlreadyHeld(rerecord && rerecord.items, takes)
    report.voices.push(summarise(voiceId, takes, dups, held, rerecord))
    report.duplicates[voiceId] = dups
    report.alreadyHeld[voiceId] = held
  }
  const { evidencePath } = require('../lib/evidence-path.cjs')
  const file = evidencePath(`tools/recording/duplicate-takes-audit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ evidence: file, since, voices: report.voices }, null, 2))
}

if (require.main === module) main()

module.exports = { duplicateTakes, asksAlreadyHeld, readerPaceMs, summarise, SAME_SITTING_MS }
