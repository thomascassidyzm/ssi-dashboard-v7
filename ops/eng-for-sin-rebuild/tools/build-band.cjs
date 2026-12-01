#!/usr/bin/env node
'use strict'
// node build-band.cjs <band file> [--out <changeset>]
// Reads an authored band (ID | new Sinhala, ID | - to delete) against the script-view snapshot and:
//   1. validates it — unknown ids, leftover calque patterns, LEGO-in-seed (L26), LEGO-in-phrase (P17),
//      and ZUT across the WHOLE course after every authored band is applied (one known prompt → one target);
//   2. writes <band>.plan.json: the text ops (with expect = the snapshot) and every NEW known text the band needs
//      a clip for (role known), plus each re-said LEGO's intro line (role presentation).
// No DB access: the snapshot came through Popty's script-view route; writes go through edit-batch / apply-changeset.
const fs = require('fs'), path = require('path')
const { seeds, shortId } = require('./snap.cjs')
const BANDS = path.join(__dirname, '..', 'bands')
const INTRO = (k) => `ඉංග්‍රීසියෙන් '${k}' කියන්නේ මෙහෙමයි:`

function parseBand(file) {
  const m = new Map()
  for (const raw of fs.readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue
    const i = line.indexOf(' | '); if (i < 0) throw new Error(`${path.basename(file)}: no " | " in: ${line}`)
    const id = line.slice(0, i).trim(), v = line.slice(i + 3).trim()
    if (m.has(id)) throw new Error(`${path.basename(file)}: ${id} authored twice`)
    m.set(id, v === '-' ? null : v)
  }
  return m
}
const normK = (s) => String(s || '').replace(/[.?!,]/g, '').replace(/\s+/g, ' ').trim()
const normT = (s) => String(s || '').toLowerCase().replace(/[.?!,]/g, '').replace(/\s+/g, ' ').trim()
const words = (s) => normK(s).replace(/\.\.\./g, ' ').split(' ').filter((w) => w && w !== '…')
// a Sinhala word may carry a case/verb suffix in context (පොත → පොතට): prefix match
const containsWords = (hay, needle) => { const H = words(hay); return words(needle).every((w) => H.some((h) => h.startsWith(w))) }
const BAD = [[/ලවා/, 'ලවා causative'], [/ඕනෑකමින්/, 'ඕනෑකමින්'], [/ලෙයික/, 'ලෙයික (English "liked")'], [/ඕනේ\s*(කළ|කර|නොකළ)/, 'ඕනේ කළ ("want-did")'],
  [/න්නේ\s+(ඕනේ|ඕනෑ)/, '-න්නේ focus + ඕනේ'], [/න්නයි(\s|$)/, '-න්නයි infinitive'], [/ෆෝකි/, 'ෆෝකි non-word'], [/කිව්ව(?!\s*දේ)(\s|$|[.?])/, 'bare කිව්ව'], [/ගොඩ(\s|$)/, 'ගොඩ for "a lot"'], [/පරාණ/, 'පරාණ']]

function build(bandFile) {
  const all = seeds()
  // only LEGOs that HAVE an intro get a re-said one (GET /api/production/eng_for_sin/introductions, snapshotted)
  const introIds = new Set(JSON.parse(fs.readFileSync(path.join(require('./snap.cjs').SNAP, 'introductions.json'), 'utf8')).legoIds)
  const authored = new Map()
  for (const f of fs.readdirSync(BANDS).filter((f) => /^\d{4}-\d{4}\.txt$/.test(f))) for (const [k, v] of parseBand(path.join(BANDS, f))) authored.set(k, { v, band: f })
  const mine = parseBand(bandFile)
  const rows = new Map() // id → {kind, row, seed, lego}
  for (const s of all) {
    rows.set(s.seed_id, { kind: 'seed', row: s, seed: s })
    for (const l of s.legos) {
      rows.set(l.lego_id, { kind: 'lego', row: l, seed: s, lego: l })
      for (const p of l.phrases) rows.set(p.type === 'lego_debut' ? `${l.lego_id}:debut` : `${l.lego_id}${shortId(p)}`, { kind: p.type === 'lego_debut' ? 'debut' : 'phrase', row: p, seed: s, lego: l })
    }
  }
  const errors = [], warns = [], flags = []
  for (const id of mine.keys()) if (!rows.has(id)) errors.push(`unknown id ${id}`)
  // final text of any row (course-wide, all bands)
  const finalOf = (id, r) => {
    if (r.kind === 'debut') { const a = authored.get(r.lego.lego_id); return a ? a.v : r.row.known_text }
    const a = authored.get(id); if (!a) return r.row.known_text
    return a.v
  }
  const ops = [], clipTexts = new Map() // text → {role, slots:[...]}
  const want = (text, role, slot) => { const k = `${role}\u0000${text}`; if (!clipTexts.has(k)) clipTexts.set(k, { text, role, slots: [] }); clipTexts.get(k).slots.push(slot) }
  for (const [id, r] of rows) {
    // A 'lego_debut' row in script-view IS the course_legos row (production-api script-view inserts it from course_legos,
    // id = the LEGO's uuid), so its text and link travel with the lego.update + lego audio.link; an op on it would be a
    // phrase.update on a non-phrase id, which the edit door refuses (BAD_OP). It stays in rows for the ZUT map only.
    if (r.kind === 'debut') continue
    if (!mine.has(id)) continue
    const nv = finalOf(id, r), old = r.row.known_text
    if (nv === null) {
      if (r.kind !== 'phrase') { errors.push(`${id}: only phrases can be deleted`); continue }
      ops.push({ op: 'phrase.delete', phrase_id: r.row.id, expect: { known_text: old }, _id: id }); continue
    }
    if (nv === old) { warns.push(`${id}: authored text equals the live text (no-op)`); continue }
    for (const [re, what] of BAD) if (re.test(nv)) warns.push(`${id}: ${what} still present: ${nv}`)
    if (r.kind === 'seed') { ops.push({ op: 'seed.update', seed_number: r.row.seed_number, set: { known_text: nv }, expect: { known_text: old }, _id: id }); want(nv, 'known', { target: 'seed', seed_number: r.row.seed_number }) }
    else if (r.kind === 'lego') {
      ops.push({ op: 'lego.update', lego_id: id, set: { known_text: nv }, expect: { known_text: old }, _id: id })
      want(nv, 'known', { target: 'lego', lego_id: id })
      if (introIds.has(id)) want(INTRO(nv), 'presentation', { target: 'lego', lego_id: id, slot: 'presentation' })
      const seedNew = finalOf(r.seed.seed_id, rows.get(r.seed.seed_id))
      if (!containsWords(seedNew, nv)) flags.push(`L26 ${id} "${r.row.target_text}" = ${nv}  not in seed: ${seedNew}  (seed EN: ${r.seed.target_text})`)
    } else {
      ops.push({ op: 'phrase.update', phrase_id: r.row.id, set: { known_text: nv }, expect: { known_text: old }, _id: id })
      want(nv, 'known', { target: 'phrase', phrase_id: r.row.id })
      if (r.kind === 'phrase' && r.row.type !== 'component') {
        const lk = finalOf(r.lego.lego_id, rows.get(r.lego.lego_id))
        if (!containsWords(nv, lk)) warns.push(`P17 ${id}: "${nv}" does not hold LEGO "${lk}"`)
      }
    }
  }
  // ZUT across the whole course (components are never introduced or played, so they are not prompts).
  // A collision is an ERROR only if it is new: the same known prompt did not already map to those targets before.
  const zutMap = (textOf) => {
    const z = new Map()
    for (const [id, r] of rows) {
      if (r.kind === 'seed' || r.row.type === 'component') continue
      const k = textOf(id, r); if (k === null) continue
      const nk = normK(k); if (!z.has(nk)) z.set(nk, new Map())
      const t = normT(r.row.target_text); if (!z.get(nk).has(t)) z.get(nk).set(t, [])
      z.get(nk).get(t).push(id)
    }
    return z
  }
  const before = zutMap((id, r) => r.row.known_text), after = zutMap(finalOf)
  const touched = new Set(ops.map((o) => o._id).concat([...mine.keys()].filter((k) => rows.get(k)?.kind === 'lego').map((k) => `${k}:debut`)))
  for (const [k, ts] of after) if (ts.size > 1) {
    const ids = [...ts.values()].flat()
    if (!ids.some((i) => touched.has(i))) continue
    const was = before.get(k), wasSame = was && [...ts.keys()].every((t) => was.has(t))
    const msg = `ZUT "${k}" → ${[...ts.keys()].map((t) => `"${t}" (${ts.get(t).slice(0, 3).join(',')})`).join(' | ')}`
    if (wasSame) warns.push(`pre-existing ${msg}`); else errors.push(msg)
  }
  return { ops, clipTexts: [...clipTexts.values()], errors, warns, flags }
}

if (require.main === module) {
  const file = path.resolve(process.argv[2])
  const r = build(file)
  const base = file.replace(/\.txt$/, '')
  fs.writeFileSync(`${base}.plan.json`, JSON.stringify({ band: path.basename(file), built_at: new Date().toISOString(), ops: r.ops, clips: r.clipTexts, flags: r.flags, warns: r.warns }, null, 1))
  const chars = r.clipTexts.reduce((a, c) => a + c.text.length, 0)
  console.log(`ops ${r.ops.length} (${r.ops.filter((o) => o.op === 'phrase.delete').length} deletes) · unique clip texts ${r.clipTexts.length} (known ${r.clipTexts.filter((c) => c.role === 'known').length}, intro ${r.clipTexts.filter((c) => c.role === 'presentation').length}) · upper-bound chars ${chars}`)
  for (const e of r.errors) console.log('ERROR', e)
  for (const w of r.warns) console.log('warn ', w)
  for (const f of r.flags) console.log('flag ', f)
  process.exit(r.errors.length ? 2 : 0)
}
module.exports = { build, parseBand, INTRO }
