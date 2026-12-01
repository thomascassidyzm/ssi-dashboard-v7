#!/usr/bin/env node
'use strict'
// cs #273 night 2 — the question twins that differ by a leading "¿" or by capitals as well as the "?" (Kai, 1 Dec:
// "the 21 held pairs ARE the same phrase"). Run AFTER night 1 checks clean, on the next nightly copy:
//   node ops/273-question-twins/census.cjs <snapdir> <census.json>
//   node ops/273-question-twins/plan-night2.cjs <census.json> <snapdir> ops/273-question-twins/night2
// Per QUESTION group the survivor is chosen as in plan.cjs (the "?" row, USE before BUILD) and KEEPS ITS CLIPS. Its words
// are spelled the course's way: an opening "¿" where that side's question rows open with one (half or more), and the
// first letter cased as that side's rows mostly are (80% or more); otherwise the survivor's own spelling stands. The
// survivor is re-spelled in place if needed; every twin is then deleted if its LEGO stays at the floor (4 BUILD / 5 USE;
// 1/1 for seeds 1-3), else given the survivor's exact words, romanisation and clips. Groups that are exact
// "?"-only twins (night 1's) or unclear are skipped and logged.
const fs = require('fs'), path = require('path')
const cs = require(path.join(__dirname, '..', '..', 'services', 'shared', 'changeset.cjs'))
const [censusFile, snapDir, outdir] = process.argv.slice(2)
const census = JSON.parse(fs.readFileSync(censusFile, 'utf8'))
const hasQ = (t) => /[?？]\s*$/.test(String(t || '').trim())
const strip = (t) => String(t || '').trim().replace(/\s*[?？]$/, '')
// English "I" is capitalised whatever the course does: never counted as a capital opening, never lowercased.
const I_WORD = /^I(\b|'[a-z]+\b)/
const log = { respelled: [], deleted: [], kept_slots: [], skipped_exact: 0, skipped_unclear: 0, no_audio: [], courses: {} }
fs.mkdirSync(outdir, { recursive: true })

function conventions(course) {
  const snap = JSON.parse(fs.readFileSync(path.join(snapDir, `${course}.json`), 'utf8'))
  const ph = snap.phrases.filter((p) => p.phrase_role === 'build' || p.phrase_role === 'use')
  const side = (k) => {
    let up = 0, n = 0
    for (const p of ph) { if (I_WORD.test(String(p[k] || '').replace(/^[¿¡"«]+/, ''))) continue; const ch = String(p[k] || '').replace(/^[¿¡"«]+/, '').charAt(0); if (ch.toLowerCase() !== ch.toUpperCase()) { n++; if (ch === ch.toUpperCase()) up++ } }
    const qs = ph.filter((p) => hasQ(p[k]))
    const opens = qs.filter((p) => /^¿/.test(String(p[k]).trim())).length
    return { upper: n ? up / n : 0.5, opensQ: qs.length ? opens / qs.length >= 0.5 : false }
  }
  return { known_text: side('known_text'), target_text: side('target_text') }
}
function spell(text, conv) {
  let t = String(text).trim()
  if (hasQ(t) && conv.opensQ && !/^¿/.test(t)) t = '¿' + t
  const m = t.match(/^([¿¡"«]*)(.)(.*)$/s)
  if (m) {
    if (conv.upper >= 0.8) t = m[1] + m[2].toUpperCase() + m[3]
    else if (conv.upper <= 0.2 && !I_WORD.test(m[2] + m[3])) t = m[1] + m[2].toLowerCase() + m[3]
  }
  return t
}

for (const [course, r] of Object.entries(census.courses)) {
  if (!r.twins.length) continue
  const conv = conventions(course)
  const ops = []
  for (const t of r.twins) {
    if (t.verdict !== 'question') { log.skipped_unclear++; continue }
    const score = (x) => (hasQ(x.known) ? 8 : 0) + (hasQ(x.target) ? 8 : 0) + (x.role === 'use' ? 2 : 0) + (x.t1 && x.t2 ? 1 : 0)
    const rows = [...t.rows].sort((a, b) => score(b) - score(a) || a.position - b.position)
    const s0 = rows[0]
    const exactOnly = rows.slice(1).every((x) => strip(x.known) === strip(s0.known) && strip(x.target) === strip(s0.target))
    if (exactOnly) { log.skipped_exact++; continue }
    if (!(s0.ka && s0.t1 && s0.t2)) { log.no_audio.push({ course, survivor: s0.id }); continue }
    const s = { ...s0, known: spell(s0.known, conv.known_text), target: spell(s0.target, conv.target_text) }
    if (s.known !== s0.known || s.target !== s0.target) {
      const set = {}, expect = {}
      if (s.known !== s0.known) { set.known_text = s.known; expect.known_text = s0.known }
      if (s.target !== s0.target) { set.target_text = s.target; expect.target_text = s0.target; set.target_text_roman = s0.roman ?? null; expect.target_text_roman = s0.roman ?? null }
      ops.push({ op: 'phrase.update', phrase_id: s0.id, set, expect })
      log.respelled.push({ course, id: s0.id, from: [s0.known, s0.target], to: [s.known, s.target] })
    }
    const seed = Number(t.lego.split(':')[0])
    const floor = seed <= 3 ? { build: 1, use: 1 } : { build: 4, use: 5 }
    const counts = { ...t.counts }
    for (const x of rows.slice(1)) {
      const expect = { known_text: x.known, target_text: x.target }
      if (counts[x.role] - 1 >= floor[x.role]) {
        counts[x.role]--
        ops.push(cs.op('phrase.delete', { phrase_id: x.id, expect, why: `question twin of ${s.id} (cs #273 night 2): one question, spelled the course's way` }))
        log.deleted.push({ course, id: x.id, survivor: s.id })
      } else {
        const set = { known_text: s.known, target_text: s.target, target_text_roman: s.roman ?? null, known_audio_id: s.ka, target1_audio_id: s.t1, target2_audio_id: s.t2 }
        const exp = { ...expect, target_text_roman: x.roman ?? null, known_audio_id: x.ka, target1_audio_id: x.t1, target2_audio_id: x.t2 }
        for (const k of Object.keys(set)) if (set[k] === exp[k] && !(k === 'target_text_roman' && exp[k] != null && 'target_text' in set)) { delete set[k]; delete exp[k] }
        if (!Object.keys(set).length) continue
        ops.push({ op: 'phrase.update', phrase_id: x.id, set, expect: exp })
        log.kept_slots.push({ course, id: x.id, role: x.role, survivor: s.id, lego: t.lego, text: [s.known, s.target] })
      }
    }
  }
  log.courses[course] = ops.length
  if (ops.length) cs.write(path.join(outdir, `${course}.changeset.jsonl`), { course, job: '#273 night 2', why: 'Merge question twins that differ by a leading "¿" or capitals as well as the "?" (Kai, 1 Dec: the same phrase); spelled the course\'s way, survivor clips kept', source: `nightly copy, census ${census.at}` }, ops)
}
fs.writeFileSync(path.join(outdir, 'plan-log.json'), JSON.stringify(log, null, 1))
console.log(JSON.stringify({ courses: log.courses, respelled: log.respelled.length, deleted: log.deleted.length, kept_slots: log.kept_slots.length, skipped_exact: log.skipped_exact, skipped_unclear: log.skipped_unclear, no_audio: log.no_audio.length }))
