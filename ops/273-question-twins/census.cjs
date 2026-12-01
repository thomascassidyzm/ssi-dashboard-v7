#!/usr/bin/env node
'use strict'
// cs #273 — census of practice-phrase twins that differ only by a trailing "?" (Tom, Easy-mode testing, 2026-12-01).
// Reads snapshot files written by tools/paid-cleanup-717/snapshot.cjs (QA copy) — touches no database.
//   node ops/273-question-twins/census.cjs <snapdir> <out.json>
const fs = require('fs'), path = require('path')
const [dir, out] = process.argv.slice(2)

// The twin key: case, surrounding space, a leading ¿ and a trailing ?/？ (with any space before it) do not count.
const key = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/^¿\s*/, '').replace(/\s*[?？]+$/, '').trim()
const hasQ = (t) => /[?？]\s*$/.test(String(t || '').trim())

const QWORD_EN = /^(how|what|what's|whats|why|where|where's|when|who|who's|whom|whose|which|do|does|did|don't|doesn't|didn't|is|isn't|are|aren't|am|was|wasn't|were|weren't|can|can't|could|couldn't|would|wouldn't|will|won't|shall|should|shouldn't|have|haven't|has|hasn't|had|hadn't|may|might|must|isn't)\b/i
// Target-side question signs, by script / language.
const TQ = [/^¿/, /est-ce que/i, /\b(qu'est-ce|pourquoi|comment|où|quand|combien|quel|quelle|quels|quelles|qui)\b/i,
  /-(tu|vous|il|elle|on|nous|ils|elles|je)\b/i, /\b(吗|呢|吧|什么|怎么|为什么|哪|谁|几|多少)/, /(か|の)$/, /\b(ли)\b/i]
// English relative/subordinate openers that look like question words but make a statement fragment.
const EMBED = /^(what|how|how much|where|when|who|why) (i|you|we|he|she|they|it's|it is not|to)\b|^that\b/i

function classify(rows, course) {
  const known = rows.map((r) => r.known_text), target = rows.map((r) => r.target_text)
  const knownEn = course.endsWith('_for_eng')
  const kq = known.some(hasQ), tq = target.some(hasQ)
  const k0 = key(known[0]).replace(/^(but|so|and|then|ok|okay),? /, '')
  const signs = []
  if (knownEn && QWORD_EN.test(k0) && !EMBED.test(k0)) signs.push('known opens like a question')
  if (TQ.some((re) => re.test(key(target[0])) || re.test(String(target[0])))) signs.push('target has a question sign')
  if (!knownEn && kq && tq) signs.push('both sides carry ? in one row')
  const anti = []
  if (knownEn && EMBED.test(k0)) anti.push('known opens with an embedded clause')
  if (knownEn && !QWORD_EN.test(k0)) anti.push('known does not open like a question')
  if (signs.length && !anti.length) return { verdict: 'question', signs }
  if (!signs.length && knownEn && anti.length && !kq) return { verdict: 'statement', signs: anti }
  return { verdict: 'unclear', signs: [...signs, ...anti] }
}

const result = { at: new Date().toISOString(), courses: {} }
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const snap = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
  const course = snap.course
  const rows = snap.phrases.filter((p) => p.phrase_role === 'build' || p.phrase_role === 'use')
  const counts = new Map()
  for (const p of rows) { const k = `${p.seed_number}:${p.lego_index}`; const c = counts.get(k) || { build: 0, use: 0 }; c[p.phrase_role]++; counts.set(k, c) }
  const groups = new Map()
  for (const p of rows) {
    const g = `${p.seed_number}:${p.lego_index}|${key(p.known_text)}|${key(p.target_text)}`
    if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p)
  }
  const twins = []
  for (const [g, rs] of groups) {
    if (rs.length < 2) continue
    const tset = new Set(rs.map((r) => `${r.known_text}|${r.target_text}`))
    if (tset.size < 2) continue // exact duplicates are someone else's item; only ?-twins here
    if (!rs.some((r) => hasQ(r.known_text) || hasQ(r.target_text))) continue
    const c = classify(rs, course)
    twins.push({ lego: g.split('|')[0], counts: counts.get(g.split('|')[0]), ...c,
      rows: rs.map((r) => ({ id: r.id, role: r.phrase_role, position: r.position, status: r.status, known: r.known_text, target: r.target_text, roman: r.target_text_roman ?? null, ka: r.ka, t1: r.t1, t2: r.t2, known_clip: (snap.clips[r.ka] || {}).text || null })) })
  }
  // course-wide twins across different LEGOs (reported, not merged: each row belongs to its own LEGO)
  const cw = new Map()
  for (const p of rows) { const g = `${key(p.known_text)}|${key(p.target_text)}`; if (!cw.has(g)) cw.set(g, new Set()); cw.get(g).add(`${p.seed_number}:${p.lego_index}|${p.known_text}|${p.target_text}`) }
  let crossLego = 0
  for (const [, s] of cw) { const legos = new Set([...s].map((x) => x.split('|')[0])); const texts = new Set([...s].map((x) => x.split('|').slice(1).join('|'))); if (legos.size > 1 && texts.size > 1) crossLego++ }
  result.courses[course] = { phrases: rows.length, twins, crossLegoTextVariants: crossLego }
}
fs.writeFileSync(out, JSON.stringify(result, null, 1))
let tot = { g: 0, q: 0, s: 0, u: 0 }
for (const [c, r] of Object.entries(result.courses)) {
  const q = r.twins.filter((t) => t.verdict === 'question').length, s = r.twins.filter((t) => t.verdict === 'statement').length, u = r.twins.length - q - s
  tot.g += r.twins.length; tot.q += q; tot.s += s; tot.u += u
  if (r.twins.length) console.log(`${c}\t${r.twins.length}\tq ${q}\ts ${s}\tunclear ${u}\tcross-LEGO ${r.crossLegoTextVariants}`)
}
console.log('TOTAL', JSON.stringify(tot))
