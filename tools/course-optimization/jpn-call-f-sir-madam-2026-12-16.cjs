#!/usr/bin/env node
'use strict'
/**
 * jpn_for_eng call F (cs #360, Kai YES 16 Dec 13:39Z): canon K10 + K32 on the formal band, seeds 642-655 only
 * (656-668, the 'you all' band, is never touched). ENGLISH ONLY: the Japanese stays exactly as it is, and its
 * ます/です ending is the target-side marker for the register.
 *
 *   node tools/course-optimization/jpn-call-f-sir-madam-2026-12-16.cjs <course.json from
 *        GET /api/admin/phrase-v4/course/jpn_for_eng> <out-batch.json> [<out-held.json>]
 *
 * Rules, in the order they are applied:
 *  - POLITE LEGO = its Japanese ends in a ます/です form (politeEnd). Its English gains ', sir' or ', madam' (K32).
 *    Which one: the honorific most of its basket's Japanese ends on (先生 = sir, 奥様 = madam); a tie goes to the seed's.
 *  - POLITE PHRASE (build/use) = its Japanese, minus any trailing 、先生 / 、奥様, ends polite. Its English must end
 *    ', sir' / ', madam' (K10). If the Japanese ends 先生 / 奥様, that word decides (and a trailing 'teacher' in the
 *    English becomes 'sir': 先生 is taught as 'sir' in this band). Otherwise the LEGO's honorific (K32: a phrase
 *    ending in sir under a madam LEGO is a break), else the seed's.
 *    A phrase whose English already ends in that word is left alone.
 *  - PLAIN PHRASE (Japanese ends in a plain form): NOT changed. Writing 'sir' over a plain Japanese ending would teach
 *    that plain form as the formal one. These are listed in the held file for Kai (K10 rule 3; the fix needs a
 *    Japanese change, which call F rules out).
 *  - A phrase with 先生/奥様 INSIDE the sentence (third person: 'what does madam need?') is held, not changed.
 *  - Components are never touched.
 */
const fs = require('fs')

const LO = 642, HI = 655
const POLITE = /(ます|です|ますか|ですか|ませんか|ませんでしたか|ました|でした|ますね|ですね|ません|ましょう|ください)$/
const HONOR = /[、,]?\s*(先生|奥様)$/

function stripEnd(t) { return String(t || '').trim().replace(/[。？?！!]+$/u, '').trim() }
function honorOf(t) { const m = stripEnd(t).match(HONOR); return m ? (m[1] === '先生' ? 'sir' : 'madam') : null }
function politeEnd(t) { return POLITE.test(stripEnd(t).replace(HONOR, '').replace(/[、,]\s*$/, '')) }
function endsWithWord(en, w) { return new RegExp(`\\b${w}[?.!]*$`, 'i').test(String(en).trim()) }

/** English with ', <w>' at the end (before a closing '?'); a trailing ', teacher' is replaced. */
function withHonor(en, w) {
  let s = String(en).trim()
  const q = /\?$/.test(s)
  s = s.replace(/[?.!]+$/, '').trim()
  s = s.replace(/,?\s*(teacher|sir|madam)$/i, '')
  return `${s}, ${w}${q ? '?' : ''}`
}

const lid = (s, i) => `S${String(s).padStart(4, '0')}L${String(i).padStart(2, '0')}`

function plan(course) {
  const seeds = new Map(course.seeds.map(s => [s.seed_number, s]))
  const ops = [], held = [], changes = []
  const legoHonor = new Map()
  for (const l of course.legos.filter(l => l.seed_number >= LO && l.seed_number <= HI)) {
    if (!politeEnd(l.target_text)) continue
    const basket = course.phrases.filter(p => p.seed_number === l.seed_number && p.lego_index === l.lego_index && p.phrase_role !== 'component')
    const n = { sir: 0, madam: 0 }
    for (const p of basket) { const h = honorOf(p.target_text); if (h) n[h]++ }
    const w = n.sir === n.madam ? (honorOf(seeds.get(l.seed_number).target_text) || 'sir') : (n.sir > n.madam ? 'sir' : 'madam')
    legoHonor.set(lid(l.seed_number, l.lego_index), w)
    if (endsWithWord(l.known_text, w)) continue
    const after = withHonor(l.known_text, w)
    ops.push({ op: 'lego.update', lego_id: lid(l.seed_number, l.lego_index), set: { known_text: after }, expect: { known_text: l.known_text } })
    changes.push({ kind: 'lego', id: lid(l.seed_number, l.lego_index), before: l.known_text, after, target: l.target_text, honor: w })
  }
  for (const p of course.phrases.filter(p => p.seed_number >= LO && p.seed_number <= HI && p.phrase_role !== 'component')) {
    const id = lid(p.seed_number, p.lego_index)
    if (!politeEnd(p.target_text)) { held.push({ id: p.id, lego: id, known: p.known_text, target: p.target_text, why: 'plain Japanese ending: not marked formal (Japanese frozen by call F)' }); continue }
    if (/(先生|奥様)/.test(stripEnd(p.target_text).replace(HONOR, ''))) { held.push({ id: p.id, lego: id, known: p.known_text, target: p.target_text, why: '先生/奥様 inside the sentence (third person): a closing sir/madam would name a second person' }); continue }
    const w = honorOf(p.target_text) || legoHonor.get(id) || honorOf(seeds.get(p.seed_number).target_text) || 'sir'
    if (endsWithWord(p.known_text, w)) continue
    const after = withHonor(p.known_text, w)
    ops.push({ op: 'phrase.update', phrase_id: p.id, set: { known_text: after }, expect: { known_text: p.known_text } })
    changes.push({ kind: 'phrase', id: p.id, lego: id, before: p.known_text, after, target: p.target_text, honor: w, known_audio_id: p.known_audio_id, target1_audio_id: p.target1_audio_id })
  }
  return { ops, held, changes }
}

if (require.main === module) {
  const [inF, outF, heldF] = process.argv.slice(2)
  if (!inF || !outF) { console.error('usage: jpn-call-f-sir-madam-2026-12-16.cjs <course.json> <out-batch.json> [<out-held.json>]'); process.exit(64) }
  const r = plan(JSON.parse(fs.readFileSync(inF, 'utf8')))
  fs.writeFileSync(outF, JSON.stringify({ ops: r.ops }, null, 1))
  if (heldF) fs.writeFileSync(heldF, JSON.stringify({ changes: r.changes, held: r.held }, null, 1))
  console.log(`ops ${r.ops.length} (lego ${r.changes.filter(c => c.kind === 'lego').length}, phrase ${r.changes.filter(c => c.kind === 'phrase').length}); held plain ${r.held.length}`)
}
module.exports = { plan, politeEnd, honorOf, withHonor }
