#!/usr/bin/env node
'use strict'
// cs #273 — turn the census into one changeset per course (Popty services/shared/changeset.cjs).
//   node ops/273-question-twins/plan.cjs <census.json> <outdir> [course...]
// Per QUESTION group: the survivor is the row whose known AND target carry the "?" (French keeps its " ?" spacing,
// other courses their majority spacing), USE before BUILD. Every other row is deleted if its LEGO stays at or above the
// phrase floor (4 BUILD / 5 USE; 1/1 for seeds 1-3), else its slot is KEPT and rewritten to the survivor's exact text
// and clips, and logged as a slot that wants a fresh phrase. Unclear groups are logged, never touched.
const fs = require('fs'), path = require('path')
const cs = require(path.join(__dirname, '..', '..', 'services', 'shared', 'changeset.cjs'))
const [censusFile, outdir, ...only] = process.argv.slice(2)
const census = JSON.parse(fs.readFileSync(censusFile, 'utf8'))
const hasQ = (t) => /[?？]\s*$/.test(String(t || '').trim())
const spacedQ = (t) => /\s[?？]\s*$/.test(String(t || ''))
const log = { kept_slots: [], unclear: [], no_audio: [], deleted: [], linked_known: [], held_not_strict: [], courses: {} }
const strip = (t) => String(t || '').trim().replace(/\s*[?？]$/, '')
const kcFile = path.join(__dirname, 'known-clips.json')
const KNOWN_CLIPS = fs.existsSync(kcFile) ? JSON.parse(fs.readFileSync(kcFile, 'utf8')) : {}
fs.mkdirSync(outdir, { recursive: true })
for (const [course, r] of Object.entries(census.courses)) {
  if (only.length && !only.includes(course)) continue
  if (!r.twins.length) continue
  const allQ = r.twins.flatMap((t) => t.rows.map((x) => x.target)).filter(hasQ)
  const preferSpace = allQ.filter(spacedQ).length * 2 > allQ.length
  const ops = []
  for (const t of r.twins) {
    if (t.verdict !== 'question') { log.unclear.push({ course, lego: t.lego, signs: t.signs, rows: t.rows.map((x) => [x.id, x.role, x.known, x.target]) }); continue }
    const score = (x) => (hasQ(x.known) ? 8 : 0) + (hasQ(x.target) ? 8 : 0) + (spacedQ(x.target) === preferSpace ? 4 : 0) + (x.role === 'use' ? 2 : 0) + (x.t1 && x.t2 ? 1 : 0)
    const rows = [...t.rows].sort((a, b) => score(b) - score(a) || a.position - b.position)
    let s = rows[0]
    // A survivor with no known clip gets the library's clip for its exact known words (known-clips.json, from Popty's
    // POST /api/audio/render dryRun, source "library", 0 characters) BEFORE its twin is moved onto it (cs #273, Astra).
    if (!s.ka && KNOWN_CLIPS[s.id]) {
      ops.push({ op: 'phrase.update', phrase_id: s.id, set: { known_audio_id: KNOWN_CLIPS[s.id] }, expect: { known_audio_id: null } })
      log.linked_known.push({ course, id: s.id, clip: KNOWN_CLIPS[s.id], text: s.known })
      s = { ...s, ka: KNOWN_CLIPS[s.id] }
    }
    const seed = Number(t.lego.split(':')[0])
    const floor = seed <= 3 ? { build: 1, use: 1 } : { build: 4, use: 5 }
    const counts = { ...t.counts }
    for (const x of rows.slice(1)) {
      // STRICT (Tom's room, 1 Dec, before the first night): merge only when BOTH sides are exactly the survivor's words
      // once a trailing "?" (and the space before it) is removed. A difference of case, a leading "¿" or anything else
      // is left untouched and logged.
      if (strip(x.known) !== strip(s.known) || strip(x.target) !== strip(s.target)) {
        log.held_not_strict.push({ course, id: x.id, survivor: s.id, known: [x.known, s.known], target: [x.target, s.target] }); continue
      }
      const expect = { known_text: x.known, target_text: x.target }
      if (counts[x.role] - 1 >= floor[x.role]) {
        counts[x.role]--
        ops.push(cs.op('phrase.delete', { phrase_id: x.id, expect, why: `?-twin of ${s.id} (cs #273): one question, kept with its "?"` }))
        log.deleted.push({ course, id: x.id, survivor: s.id })
      } else {
        if (!(s.t1 && s.t2 && s.ka)) { log.no_audio.push({ course, survivor: s.id, row: x.id }); continue }
        // The survivor's romanisation travels with its words (the edit door refuses a stale one: ROMAN_STALE).
        const set = { known_text: s.known, target_text: s.target, target_text_roman: s.roman ?? null, known_audio_id: s.ka, target1_audio_id: s.t1, target2_audio_id: s.t2 }
        const exp = { ...expect, target_text_roman: x.roman ?? null, known_audio_id: x.ka, target1_audio_id: x.t1, target2_audio_id: x.t2 }
        for (const k of Object.keys(set)) if (set[k] === exp[k] && !(k === "target_text_roman" && exp[k] != null && "target_text" in set)) { delete set[k]; delete exp[k] }
        if (!Object.keys(set).length) continue
        ops.push({ op: 'phrase.update', phrase_id: x.id, set, expect: exp })
        log.kept_slots.push({ course, id: x.id, role: x.role, survivor: s.id, lego: t.lego, counts: t.counts, text: s.known })
      }
    }
  }
  log.courses[course] = ops.length
  if (ops.length) cs.write(path.join(outdir, `${course}.changeset.jsonl`), { course, job: '#273', why: 'Merge practice phrases that differ only by a trailing "?" into the question form (Tom, Easy-mode testing 2026-12-01)', source: `nightly copy, census ${census.at}` }, ops)
}
fs.writeFileSync(path.join(outdir, 'plan-log.json'), JSON.stringify(log, null, 1))
console.log(JSON.stringify({ courses: log.courses, deleted: log.deleted.length, kept_slots: log.kept_slots.length, linked_known: log.linked_known.length, held_not_strict: log.held_not_strict.length, unclear: log.unclear.length, no_audio: log.no_audio.length }))
