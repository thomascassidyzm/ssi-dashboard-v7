#!/usr/bin/env node
// cs #714·AM (Kai's "#709" apply): eng_for_ben — the already-ruled families from #698·AM's re-check (d/7e4d8a25, 30 Nov).
// PLANS ONLY, from the nightly-copy snapshot (no DB code: ops/paid-cleanup-scan-447/copy-read.cjs snap wrote it).
//   node plan.cjs <snapshot dir>   → ops/paid-cleanup-ben-709/plan.json, A.changeset.jsonl, B-candidates.json
// Families (numbers are the doc's):
//   1 seed-sentence rows under a LEGO before the seed's LAST NEW LEGO (P1/P26, Tom r-2026-09-27 + r-2026-11-05):
//       exact twin (known+target) under the last new LEGO → delete; otherwise MOVE there (insert + its own 3 clips, then
//       the original is deleted only once the copy landed: make-before-break, A2). #698's "exact twin" matched the
//       ENGLISH only; where the Bengali differs the early row is the only place the seed's own prompt is practised (P26),
//       so it is MOVED, not deleted (taste-safe, listed). A move whose row does not contain the last LEGO (P17) is HELD.
//   2 "we'll" → "we will" on the English (P27/K29). Text edit → render (B).
//   4 the 7 P17 rows (doc wording; S0226L01U03 is deleted, not reworded, because the doc's reword equals U05 exactly).
//   5 the 8 statement/question rows (ZUT/K8): 5 punctuation-only (A, 0 chars), 3 Bengali questions (B).
//   6 the 8 one-LEGO-too-early rows, as the doc lists them.
//   3 the 2 L32 LEGOs whose English is gapped too: grown to the whole chunk (= the seed sentence), broken rows fixed or
//       deleted, intro re-voiced. All-or-nothing per LEGO (B).
// HELD and untouched: the 9 Bengali-only-gap LEGOs, S0211 doesn't/didn't, S0228/S0501/S0573, S0398 "become".
'use strict'
const fs = require('fs')
const path = require('path')
const snapDir = path.resolve(process.argv[2] || '')
process.env.P717_SNAP = snapDir
const L = require('../../paid-cleanup-717/tools/lib.cjs')
const cs = require('../../../services/shared/changeset.cjs')
const COURSE = 'eng_for_ben'
const DIR = path.resolve(__dirname, '..')
const C = L.load(COURSE)
const PLAYED = (p) => p.phrase_role === 'build' || p.phrase_role === 'use'
const legosOf = (n) => C.legos.filter((l) => l.seed_number === n)
const rowById = new Map(); for (const l of C.legos) for (const p of l.rows) rowById.set(p.sid, { p, l })
const get = (sid) => { const r = rowById.get(sid); if (!r) throw new Error(`row ${sid} not in the copy`); return r }
const out = { course: COURSE, db: C.db, at: new Date().toISOString(), families: {}, held: [], listed: [], thin: [], reworded_differently: [] }
const fam = (k) => (out.families[k] ||= { delete: [], move: [], edit: [], held: [] })
const A = [], Bcand = []           // A ops; B candidate groups (each needs its renders before it may go)
const touched = new Set()
const FULL = new Map(Object.values(JSON.parse(fs.readFileSync(path.join(snapDir, 'baskets.json'), 'utf8'))).flat().map((r) => [r.id, r]))
const COPY_COLS = ['known_text', 'target_text', 'phrase_role', 'introduce', 'status', 'register', 'difficulty', 'connected_lego_ids', 'target_text_roman',
  'word_count', 'lego_count', 'target_syllable_count', 'decomposition', 'decomposition_course_version', 'known_gloss_segments', 'frame_mask', 'target_phrase_id']

// ---------- helpers ----------
const nextSlot = new Map()         // dest lego_id → { u, b, pos } counters
function counters(l) {
  if (!nextSlot.has(l.lego_id)) {
    let u = 0, b = 0
    for (const r of l.rows) { const m = r.sid.match(/([BU])(\d+)$/); if (m) { if (m[1] === 'U') u = Math.max(u, +m[2]); else b = Math.max(b, +m[2]) } }
    nextSlot.set(l.lego_id, { u, b, pos: l.rows.reduce((m, r) => Math.max(m, r.position || 0), 0) })
  }
  return nextSlot.get(l.lego_id)
}
const del = (p, why) => ({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text }, why })
function moveOps(p, dest, why) {
  const c = counters(dest); const role = p.phrase_role
  if (role === 'use') c.u++; else c.b++
  c.pos++
  const id = L.makePhraseId(COURSE, dest.seed_number, dest.lego_index, role, role === 'use' ? c.u : c.b)
  if (rowById.has(L.short(id))) throw new Error(`id clash ${id}`)
  // The moved row is the SAME row in a new basket: every content column is copied from the copy's full row
  // (copy-read.cjs baskets), only its home (lego_index, position, label in the id) and lego_position change.
  const full = FULL.get(p.id)
  if (!full) throw new Error(`no full row for ${p.id} in baskets.json`)
  const row = { id, seed_number: dest.seed_number, lego_index: dest.lego_index, position: c.pos }
  for (const k of COPY_COLS) if (full[k] !== undefined) row[k] = full[k]
  row.metadata = { ...(full.metadata || {}), moved_from: p.sid, moved_by: 'cs709-ben-move', moved_why: why }
  row.lego_position = L.computeLegoPosition(p.target_text, dest.target_text)
  const ops = [{ op: 'phrase.insert', row, group: `move:${p.sid}` }]
  for (const [slot, k] of [['known', 'ka'], ['target1', 't1'], ['target2', 't2']]) if (p[k]) ops.push({ op: 'audio.link', target: 'phrase', phrase_id: id, slot, audio_id: p[k], group: `move:${p.sid}` })
  return { id, ops, silent: ['ka', 't1', 't2'].filter((k) => !p[k]) }
}
const contains = (l, p) => L.checkWordContainment(l.target_text, p.target_text) && L.checkWordContainment(l.known_text, p.known_text)
function placeOrDelete(f, p, src, dest, why) {
  if (touched.has(p.sid)) return
  touched.add(p.sid)
  const twin = dest.rows.find((q) => PLAYED(q) && C.key(q.known_text, q.target_text) === C.key(p.known_text, p.target_text))
  if (twin) { A.push({ ...del(p, `${why}; exact twin ${twin.sid} under ${dest.lego_id}`), group: `del:${p.sid}` }); fam(f).delete.push({ id: p.sid, twin: twin.sid, known: p.known_text, target: p.target_text }); return }
  // Contiguous: #698 listed S0468/S0499/S0517 because the last LEGO is not contiguous in the sentence (P17); K8's split
  // licence is "a word put between", not a clause (S0499: "should … close the window" around "open the door and").
  const n = (t) => ` ${L.normalizeForContainment(t).replace(/\s+/g, ' ').trim()} `
  if (!n(p.target_text).includes(n(dest.target_text))) {
    fam(f).held.push({ id: p.sid, why: `${dest.lego_id} "${dest.target_text}" is not contiguous in it (P17, doc lists it) — listed, not moved`, target: p.target_text }); return
  }
  const m = moveOps(p, dest, why)
  A.push(...m.ops)
  const engTwin = dest.rows.find((q) => PLAYED(q) && C.zt(q.target_text) === C.zt(p.target_text))
  fam(f).move.push({ id: p.sid, from: src.lego_id, to: dest.lego_id, new_id: L.short(m.id), known: p.known_text, target: p.target_text,
    ...(engTwin ? { english_twin: engTwin.sid, english_twin_known: engTwin.known_text, note: 'doc called this an exact twin; the Bengali differs, so moved (P26), not deleted' } : {}),
    ...(m.silent.length ? { silent_before: m.silent } : {}) })
}

// ---------- family 1 ----------
const hits = JSON.parse(fs.readFileSync(path.join(process.env.HOME, 'ssi-evidence/ssi-dashboard-v7/ops/nightly-course-scan/ssi_copy_20261130t033000z_b/eng_for_ben.hits.json'), 'utf8')).hits
const untaught = new Set(hits.untaught_target.map((h) => h.id))
for (const s of C.seeds.values()) {
  const mine = legosOf(s.seed_number), news = mine.filter((l) => l.is_new)
  if (!news.length) continue
  const last = news[news.length - 1], key = C.key(s.known_text, s.target_text)
  for (const l of mine) {
    if (l === last) continue
    for (const p of l.rows) if (PLAYED(p) && C.key(p.known_text, p.target_text) === key)
      placeOrDelete(untaught.has(p.sid) ? '1a-untaught' : '1b-placement', p, l, last, `seed ${s.seed_number} sentence belongs under its last new LEGO (P1/P26)`)
  }
}
// ---------- family 6 (doc's list) ----------
for (const [sid, twin] of [['S0004L01U06', 'S0004L02U01'], ['S0220L02U05', 'S0220L03U05']]) {
  const { p } = get(sid); touched.add(sid)
  A.push({ ...del(p, `one LEGO too early; twin ${twin} (doc d/7e4d8a25 type 6)`), group: `del:${sid}` }); fam('6').delete.push({ id: sid, twin, known: p.known_text, target: p.target_text })
}
{ const { p } = get('S0476L01B01'); touched.add(p.sid); A.push({ ...del(p, '"end" untaught by S0476L01 and no later LEGO carries it (doc type 6)'), group: 'del:S0476L01B01' }); fam('6').delete.push({ id: p.sid, known: p.known_text, target: p.target_text }) }
for (const [sid, dest] of [['S0005L02U05', 'S0005L04'], ['S0005L03U05', 'S0005L04'], ['S0220L01U01', 'S0220L03'], ['S0220L01U02', 'S0220L03'], ['S0220L01U03', 'S0220L03']]) {
  const { p, l } = get(sid); placeOrDelete('6', p, l, C.byLego.get(dest), `word taught only at ${dest} (doc type 6, P1)`)
}

// ---------- text edits (B candidates) ----------
function edit(f, sid, set, why, extra = {}) {
  const { p, l } = get(sid)
  if (touched.has(sid)) throw new Error(`${sid} touched twice`)
  touched.add(sid)
  const want = { known_text: set.known_text ?? p.known_text, target_text: set.target_text ?? p.target_text }
  const dup = l.rows.find((q) => q !== p && PLAYED(q) && C.key(q.known_text, q.target_text) === C.key(want.known_text, want.target_text))
  if (dup) throw new Error(`${sid}: new text equals ${dup.sid}`)
  const s = {}, e = { known_text: p.known_text, target_text: p.target_text }
  for (const k of ['known_text', 'target_text']) if (want[k] !== p[k]) s[k] = want[k]
  const sides = []
  if (s.known_text !== undefined && C.zk(s.known_text) !== C.zk(p.known_text)) sides.push({ role: 'known', text: s.known_text, old: p.ka })
  if (s.target_text !== undefined && C.zt(s.target_text) !== C.zt(p.target_text)) sides.push({ role: 'target1', text: s.target_text, old: p.t1 }, { role: 'target2', text: s.target_text, old: p.t2 })
  const g = { group: extra.group || `edit:${sid}`, family: f, ops: [{ op: 'phrase.update', phrase_id: p.id, set: s, expect: e }], renders: sides.map((x) => ({ ...x, phraseId: p.id })) }
  fam(f).edit.push({ id: sid, from: e, to: want, renders: sides.map((x) => x.role), why, ...extra.note ? { note: extra.note } : {} })
  return g
}
// 2: we'll → we will
for (const l of C.legos) for (const p of l.rows) if (/\bwe['’]ll\b/i.test(p.target_text)) {
  Bcand.push(edit('2', p.sid, { target_text: p.target_text.replace(/\b(w)e['’]ll\b/gi, (m, w) => `${w}e will`) }, '"we\'ll" is never taught; "we will" is (P27/K29)'))
}
// 4: P17
Bcand.push(edit('4', 'S0064L03B03', { target_text: "learning English isn't easy" }, 'row must contain its LEGO "isn\'t" (P17); doc wording'))
Bcand.push(edit('4', 'S0170L01B04', { target_text: "I'd like you to help me" }, 'row must contain its LEGO "I\'d like you to" (P17); also the ZUT clash with the LEGO; doc'))
Bcand.push(edit('4', 'S0180L01B03', { target_text: "I'd like to read a book today" }, 'row must contain its LEGO "I\'d like to read" (P17); doc'))
Bcand.push(edit('4', 'S0226L01U02', { known_text: 'লোকটা কোথায়?', target_text: 'where is the man?' }, 'row must contain its LEGO "the man" on both sides (P17); doc'))
for (const sid of ['S0226L01B01', 'S0226L01B03']) { const { p } = get(sid); touched.add(sid); A.push({ ...del(p, 'does not carry its LEGO "the man" (P17, doc)'), group: `del:${sid}` }); fam('4').delete.push({ id: sid, known: p.known_text, target: p.target_text }) }
{ const { p } = get('S0226L01U03'); touched.add(p.sid); A.push({ ...del(p, 'doc reword "the man is helping me" = S0226L01U05 exactly; deleted instead (P17)'), group: 'del:S0226L01U03' })
  fam('4').delete.push({ id: p.sid, known: p.known_text, target: p.target_text, note: 'TASTE: doc said reword to "the man", which would duplicate U05 word for word; deleted instead' }) }
// 5: ZUT/K8 — punctuation-only (0 chars) go in A with their own clips re-linked; questions in B
function punct(sid, set, relink) {
  const { p } = get(sid); touched.add(sid)
  const s = {}; for (const k of Object.keys(set)) if (set[k] !== p[k]) s[k] = set[k]
  A.push({ op: 'phrase.update', phrase_id: p.id, set: s, expect: { known_text: p.known_text, target_text: p.target_text }, group: `punct:${sid}` })
  for (const [slot, id] of Object.entries(relink)) if (id) A.push({ op: 'audio.link', target: 'phrase', phrase_id: p.id, slot, audio_id: id, group: `punct:${sid}` })
  fam('5').edit.push({ id: sid, set: s, relink, renders: [] })
}
for (const [sid, lego] of [['S0021L02B01', 'S0021L02'], ['S0033L02B01', 'S0033L02'], ['S0075L01B01', 'S0075L01']]) {
  const l = C.byLego.get(lego); const { p } = get(sid)
  if (C.zt(l.target_text) !== C.zt(p.target_text)) throw new Error(`${sid} words differ from ${lego}`)
  punct(sid, { target_text: l.target_text }, { target1: p.t1, target2: p.t2 })   // same words; the row keeps its own clips
}
{ const l = C.byLego.get('S0017L02'); const { p } = get('S0017L02B01')
  const kc = l.ka && C.clips[l.ka]
  punct('S0017L02B01', { known_text: l.known_text }, { known: kc && !/[?？]/.test(kc.text) ? l.ka : p.ka }) }
{ const { p } = get('S0107L03B02'); const want = p.known_text.replace(/[?？]\s*$/, '')
  const stmt = Object.entries(C.clips).find(([, c]) => c.role === 'known' && c.text === want && c.voice_id === (C.clips[p.ka] || {}).voice_id)
  punct('S0107L03B02', { known_text: want }, { known: stmt ? stmt[0] : p.ka })
  if (!stmt) out.listed.push({ id: 'S0107L03B02', note: 'no question-less Bengali clip in the course; the row keeps its own clip (same words, question intonation). The library-first route would answer with that same clip, so no render was asked for.' }) }
Bcand.push(edit('5', 'S0021L02B03', { known_text: 'তুমি কি দ্রুত শিখছ?' }, 'Bengali made a question to match "are you learning quickly?" (ZUT/K8); doc'))
Bcand.push(edit('5', 'S0033L02B02', { known_text: 'তুমি কি সারাদিন শিখছিলে?' }, 'Bengali made a question (ZUT/K8); doc'))
Bcand.push(edit('5', 'S0278L01B03', { known_text: 'গত রাতে কি শেষ করতে হয়েছিল?' }, 'Bengali made a question (ZUT/K8)', { note: 'TASTE: smallest edit — "কি" + "?" added, no subject added (the LEGO has none)' }))

// 3: L32 — grow to the whole chunk; all ops of one LEGO are ONE group
const TEMPLATE = (x) => `ইংরেজিে — '${x}' — হয়:`
function l32(legoId, newK, newT, keep, rewrites, deletes) {
  const l = C.byLego.get(legoId)
  const g = { group: `l32:${legoId}`, family: '3', ops: [], renders: [] }
  g.ops.push({ op: 'lego.update', lego_id: legoId, set: { known_text: newK, target_text: newT }, expect: { known_text: l.known_text, target_text: l.target_text } })
  g.renders.push({ role: 'known', text: newK, legoId, old: l.ka }, { role: 'target1', text: newT, legoId, old: l.t1 }, { role: 'target2', text: newT, legoId, old: l.t2 },
    { role: 'presentation', text: TEMPLATE(newK), legoId, old: l.pres, intro: true })
  const rec = { lego: legoId, from: { known: l.known_text, target: l.target_text }, to: { known: newK, target: newT }, kept: keep, edited: [], deleted: [] }
  for (const sid of deletes) { const { p } = get(sid); touched.add(sid); g.ops.push(del(p, `L32: row of the gapped LEGO ${legoId}, cannot carry the whole chunk`)); rec.deleted.push({ id: sid, known: p.known_text, target: p.target_text }) }
  for (const [sid, k, t] of rewrites) {
    const e = edit('3', sid, { known_text: k, target_text: t }, `L32: carries the whole grown LEGO ${legoId}`)
    g.ops.push(...e.ops); g.renders.push(...e.renders); rec.edited.push({ id: sid, known: k, target: t })
  }
  for (const r of l.rows) if (PLAYED(r) && !touched.has(r.sid) && !keep.includes(r.sid)) throw new Error(`${r.sid} undecided`)
  fam('3').edit.push(rec)
  return g
}
Bcand.push(l32('S0608L03', 'এটাই করার বুদ্ধিমানের কাজ হত', 'it would have been the sensible thing to do', ['S0608L03U01'],
  [['S0608L03U04', 'আমার বাবা জানেন এটাই করার বুদ্ধিমানের কাজ হত।', 'my father knows it would have been the sensible thing to do'],
   // S0608L03U05 "I know …" is DELETED, not reworded: its reword is refused EXISTS_IN_LANGUAGE (recorded in eng in another
   // voice; a second performance needs Kai's re-record grant). Dry run 30 Nov 17:3xZ. The refusal is the answer.
  ],
  ['S0608L03B01', 'S0608L03B02', 'S0608L03B03', 'S0608L03U05']))
Bcand.push(l32('S0615L02', 'আমি মনে করতাম তুমি এটা বলতে খুব সাহসী ছিলে', 'I thought you were very brave to say that', ['S0615L02U01'],
  [['S0615L02U02', 'কিন্তু আমি মনে করতাম তুমি এটা বলতে খুব সাহসী ছিলে।', 'but I thought you were very brave to say that'],
   ['S0615L02U03', 'এবং আমি মনে করতাম তুমি এটা বলতে খুব সাহসী ছিলে।', 'and I thought you were very brave to say that']],
  ['S0615L02B01', 'S0615L02B03', 'S0615L02U04', 'S0615L02U05']))

// ---------- thin baskets (taste-safe: moves still made, LEGOs listed) ----------
const count = (l) => l.rows.filter(PLAYED).length
const sizes = C.legos.filter((l) => l.is_new).map(count).sort((a, b) => a - b)
const floor = sizes[Math.floor(sizes.length * 0.1)]
const gone = new Set([...A.filter((o) => o.op === 'phrase.delete').map((o) => L.short(o.phrase_id)),
  ...Object.values(out.families).flatMap((f) => f.move.map((m) => m.id)), ...Bcand.flatMap((g) => g.ops.filter((o) => o.op === 'phrase.delete').map((o) => L.short(o.phrase_id)))])
for (const l of C.legos) if (l.is_new) { const before = count(l), after = l.rows.filter((r) => PLAYED(r) && !gone.has(r.sid)).length
  const added = Object.values(out.families).flatMap((f) => f.move).filter((m) => m.to === l.lego_id).length
  if (after + added < before && after + added < floor) out.thin.push({ lego: l.lego_id, before, after: after + added, floor }) }
out.basket_floor = { p10_build_use_per_new_lego: floor, median: sizes[Math.floor(sizes.length / 2)] }
out.held_untouched = ['9 Bengali-only-gap LEGOs: S0534L02 S0547L02 S0549L02 S0557L02 S0589L02 S0599L02 S0616L01 S0626L02 S0630L01 (Kai principle call)',
  'S0211L02 doesn\'t/didn\'t (Kai call)', 'S0228L01, S0501, S0573L02 seed/LEGO-level P17 (Kai call)', 'S0398L02U01 "become" (not chased)']
out.counts = Object.fromEntries(Object.entries(out.families).map(([k, f]) => [k, { delete: f.delete.length, move: f.move.length, edit: f.edit.length, held: f.held.length }]))
out.render_slots = Bcand.reduce((n, g) => n + g.renders.length, 0)
out.render_chars_max = Bcand.reduce((n, g) => n + g.renders.reduce((m, r) => m + r.text.length, 0), 0)

// ---------- guards: Kai's live pre-check (19 Nov) — the seed and LEGO each op stands on must still read as the copy did ----------
const legoOfPhraseId = (pid) => L.short(pid).slice(0, 8)
function guardFor(o) {
  const ids = new Set()
  if (o.op === 'phrase.insert') ids.add(L.short(o.row.id).slice(0, 8))
  else if (o.phrase_id) ids.add(legoOfPhraseId(o.phrase_id))
  if (o.lego_id) ids.add(o.lego_id)
  const m = o.op === 'phrase.insert' ? o.row.metadata && o.row.metadata.moved_from : null
  if (m) ids.add(m.slice(0, 8))
  const n = Number([...ids][0].slice(1, 5))
  const s = C.seeds.get(n)
  return { seed_number: n, seed: { known_text: s.known_text, target_text: s.target_text },
    legos: [...ids].map((id) => { const l = C.byLego.get(id); return { lego_id: id, known_text: l.known_text, target_text: l.target_text } }) }
}
for (const g of Bcand) {
  const gs = new Map(); for (const o of g.ops) { const x = guardFor(o); for (const l of x.legos) gs.set(l.lego_id, { ...l, seed_number: x.seed_number, seed: x.seed }) }
  // an L32 LEGO may already read as its NEW text on a resumed night
  for (const o of g.ops) if (o.op === 'lego.update') { const x = gs.get(o.lego_id); x.alt = { known_text: o.set.known_text, target_text: o.set.target_text } }
  g.guard = [...gs.values()]
}
// ---------- write ----------
const strip = (o) => { const { group, why, ...rest } = o; return rest }
const header = { course: COURSE, job: '#714·AM (Kai #709)', why: 'eng_for_ben ruled families 1/4/5/6 (moves, deletes, 0-char edits) from #698·AM d/7e4d8a25', source: `nightly copy ${C.db}` }
cs.write(path.join(DIR, 'A.changeset.jsonl'), { ...header, id: 'eng_for_ben-709-A' }, A.map(strip))
fs.writeFileSync(path.join(DIR, 'A.groups.json'), JSON.stringify(A.map((o, i) => ({ i, group: o.group, op: o.op, why: o.why || null, guard: guardFor(o) })), null, 1))
fs.writeFileSync(path.join(DIR, 'B-candidates.json'), JSON.stringify({ course: COURSE, db: C.db, template: TEMPLATE('{X}'), groups: Bcand }, null, 1))
fs.writeFileSync(path.join(DIR, 'plan.json'), JSON.stringify(out, null, 1))
console.log(JSON.stringify({ counts: out.counts, A_ops: A.length, B_groups: Bcand.length, render_slots: out.render_slots, render_chars_max: out.render_chars_max, thin: out.thin.length, floor: out.basket_floor }))
