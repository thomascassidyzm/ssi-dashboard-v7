#!/usr/bin/env node
'use strict'
// tools/course-optimization/ita-thin-fill-954.cjs — cs #954·AR / #966·AR: the Italian thin-basket fill (plan #480·AQ,
// d/f65a6962), TEXT ONLY. Kai YES 8 Dec 16:11Z ("Apply the Italian thin-basket fill to all three courses, text only? Y");
// Tom YES 8 Dec 10:30Z + 16:15Z.
//
// FILES ONLY — this never talks to the database. It turns <course>.fill.json into a changeset
// (services/shared/changeset.cjs) that tools/changeset/apply-changeset.cjs pushes through Popty's edit door.
//
// The edit door's `expect` guards updates and deletes, but NOT inserts, so every basket is pre-checked here against a
// LIVE read taken just before the apply (Popty's own GET /api/production/<course>/seeds, saved to a file):
// a basket whose LEGO (known/target/type/components), seed (known/target) or row set (id+known+target) differs from the
// copy the plan was built on is HELD whole — new rows and that basket's deletes/re-says together. A new row whose
// target already exists in the live basket is held too. Held rows are never reworded here.
//
//   node tools/course-optimization/ita-thin-fill-954.cjs build <course> <fill.json> <copy dump.json> <live seeds.json> <outdir>
//        → <outdir>/<course>.changeset.jsonl + <outdir>/<course>.held.json
//   node tools/course-optimization/ita-thin-fill-954.cjs readback <changeset.jsonl> <live seeds.json>
//        → what of the changeset is now true live (inserted ids present with their texts, deletes gone, updates set)
const fs = require('fs')
const path = require('path')
const changeset = require('../../services/shared/changeset.cjs')

const JOB = '#966·AR (re-run of #954·AR; plan #480·AQ d/f65a6962)'
const SOURCE = 'cs #966·AR Italian thin-basket fill (plan #480·AQ, Kai YES 8 Dec)'
const norm = (s) => String(s || '').toLowerCase().replace(/’/g, "'").replace(/[.,!?;:"«»¿¡。，？！、]+/g, ' ').replace(/\s+/g, ' ').trim()
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const basketOf = (seed, idx) => `S${String(seed).padStart(4, '0')}L${String(idx).padStart(2, '0')}`
const parseBasket = (b) => { const m = /^S(\d{4})L(\d{2})$/.exec(b); if (!m) throw new Error(`bad basket ${b}`); return { seed: +m[1], idx: +m[2] } }
const sid = (id) => String(id).split(':').pop()

/** Index either a nightly-scan dump {seeds, legos, phrases} or Popty's GET …/seeds {seeds:[{legos:[{basket_phrases}]}]}. */
function indexCourse(x) {
  const seeds = new Map(), legos = new Map(), baskets = new Map()
  let phraseCount = 0
  const addPhrase = (p) => {
    const b = basketOf(p.seed_number, p.lego_index)
    if (!baskets.has(b)) baskets.set(b, [])
    baskets.get(b).push(p); phraseCount++
  }
  if (Array.isArray(x.legos) && Array.isArray(x.phrases)) {
    for (const s of x.seeds) seeds.set(s.seed_number, s)
    for (const l of x.legos) legos.set(basketOf(l.seed_number, l.lego_index), l)
    for (const p of x.phrases) addPhrase(p)
  } else {
    for (const s of x.seeds || []) {
      seeds.set(s.seed_number, s)
      for (const l of s.legos || []) {
        legos.set(basketOf(l.seed_number, l.lego_index), l)
        for (const p of l.basket_phrases || []) addPhrase(p)
      }
    }
  }
  return { seeds, legos, baskets, phraseCount }
}

const rowSet = (rows) => (rows || []).map((p) => `${sid(p.id)}|${p.known_text}|${p.target_text}`).sort()

/** Why a basket must be held: live differs from the copy the plan was built on. null = clear. */
function basketDrift(b, copy, live) {
  const { seed } = parseBasket(b)
  const cl = copy.legos.get(b), ll = live.legos.get(b)
  if (!cl) return 'basket not in the plan copy'
  if (!ll) return 'LEGO gone from live'
  for (const c of ['known_text', 'target_text', 'type', 'components']) {
    if (!same(cl[c], ll[c])) return `LEGO ${c} changed: copy ${JSON.stringify(cl[c])} → live ${JSON.stringify(ll[c])}`
  }
  const cs = copy.seeds.get(seed), ls = live.seeds.get(seed)
  if (!ls) return 'seed gone from live'
  for (const c of ['known_text', 'target_text']) {
    if (!same(cs && cs[c], ls[c])) return `seed ${c} changed: copy ${JSON.stringify(cs && cs[c])} → live ${JSON.stringify(ls[c])}`
  }
  const a = rowSet(copy.baskets.get(b)), z = rowSet(live.baskets.get(b))
  if (!same(a, z)) {
    const gone = a.filter((r) => !z.includes(r)), added = z.filter((r) => !a.includes(r))
    return `basket rows changed since the copy: ${gone.length ? `copy-only ${gone.slice(0, 3).join(' ; ')}` : ''}${gone.length && added.length ? ' / ' : ''}${added.length ? `live-only ${added.slice(0, 3).join(' ; ')}` : ''}`
  }
  return null
}

function build(course, fillFile, copyFile, liveFile, outDir) {
  const fill = JSON.parse(fs.readFileSync(fillFile, 'utf8'))
  if (fill.course && fill.course !== course) throw new Error(`fill is for ${fill.course}, not ${course}`)
  const copy = indexCourse(JSON.parse(fs.readFileSync(copyFile, 'utf8')))
  const live = indexCourse(JSON.parse(fs.readFileSync(liveFile, 'utf8')))
  // A short live read (a failed embed, a truncated response) would make every basket look drifted — or worse, empty.
  if (live.phraseCount < copy.phraseCount * 0.9 || live.legos.size < copy.legos.size * 0.9) {
    throw new Error(`live read looks short (${live.phraseCount} phrases / ${live.legos.size} LEGOs vs copy ${copy.phraseCount} / ${copy.legos.size}); refusing to build`)
  }
  let dz = null
  try { dz = require('../../services/phrase-decomposer.cjs') } catch { dz = null }
  const allLegos = [...live.legos.values()]

  const byBasket = new Map()
  const add = (b, kind, item) => { if (!byBasket.has(b)) byBasket.set(b, { rows: [], ops: [] }); byBasket.get(b)[kind].push(item) }
  for (const r of fill.rows || []) add(r.basket, 'rows', r)
  for (const o of fill.ops || []) add(o.basket, 'ops', o)

  const ops = [], held = [], plannedIds = []
  const hold = (b, item, why, expected, liveHolds) => held.push({ basket: b, row: item.row || null, op: item.op || 'insert', role: item.role || null,
    known: item.known, target: item.target, expected: expected || null, live: liveHolds || null, why })

  for (const [b, { rows, ops: bops }] of [...byBasket.entries()].sort(([a], [z]) => a.localeCompare(z))) {
    const drift = basketDrift(b, copy, live)
    if (drift) { for (const it of [...bops, ...rows]) hold(b, it, drift); continue }
    const { seed, idx } = parseBasket(b)
    const lego = live.legos.get(b)
    const liveRows = live.baskets.get(b) || []
    const byId = new Map(liveRows.map((p) => [sid(p.id), p]))

    // 1. Deletes / re-says / component drops — expect = what the copy (= live, checked above) holds.
    for (const o of bops) {
      const p = o.row ? byId.get(o.row) : null
      if (!p) { hold(b, o, `${o.row} not in the live basket`); continue }
      if (o.op === 'delete' || o.op === 'drop_component') {
        if (p.known_text !== o.known || p.target_text !== o.target) { hold(b, o, 'row text differs from the plan', `${o.known} | ${o.target}`, `${p.known_text} | ${p.target_text}`); continue }
        ops.push(changeset.op('phrase.delete', { phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text }, why: o.why }))
        if (o.op === 'drop_component') {
          const comps = Array.isArray(lego.components) ? lego.components : []
          const keep = comps.filter((c) => !(c.known === o.known && c.target === o.target))
          if (keep.length === comps.length) { hold(b, { ...o, op: 'lego.components' }, 'component not in the live LEGO', `${o.known} = ${o.target}`, JSON.stringify(comps)); continue }
          ops.push(changeset.op('lego.update', { lego_id: lego.lego_id || b, set: { components: keep }, expect: { known_text: lego.known_text, target_text: lego.target_text, components: comps }, why: o.why }))
        }
      } else if (o.op === 'reknown') {
        if (p.known_text !== o.was || p.target_text !== o.target) { hold(b, o, 'row text differs from the plan', `${o.was} | ${o.target}`, `${p.known_text} | ${p.target_text}`); continue }
        ops.push(changeset.op('phrase.update', { phrase_id: p.id, set: { known_text: o.known }, expect: { known_text: p.known_text, target_text: p.target_text }, why: o.why }))
      } else hold(b, o, `unknown plan op ${o.op}`)
    }

    // 2. New rows — next free label per role, appended after the basket's last non-component position.
    const taken = new Set(liveRows.map((p) => norm(p.target_text)))
    const next = { B: 0, U: 0 }
    for (const p of liveRows) { const m = /L\d{2}([BU])(\d+)$/.exec(sid(p.id)); if (m) next[m[1]] = Math.max(next[m[1]], +m[2]) }
    // (course, seed, lego_index, position) is unique and components may sit low (S0055L01C01 at 12), so count every row below 900.
    let pos = Math.max(0, ...liveRows.filter((p) => (p.position || 0) < 900).map((p) => p.position || 0))
    const vocab = dz ? allLegos.filter((l) => l.seed_number <= seed).map((l) => ({ lego_id: l.lego_id || basketOf(l.seed_number, l.lego_index), target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number })) : null
    for (const r of rows) {
      if (!['build', 'use'].includes(r.role)) { hold(b, r, `unknown role ${r.role}`); continue }
      if (taken.has(norm(r.target))) { hold(b, r, 'target already in the live basket (filled since)', null, r.target); continue }
      taken.add(norm(r.target))
      const L = r.role === 'build' ? 'B' : 'U'
      next[L] += 1; pos += 1
      const id = `${course}:${b}${L}${String(next[L]).padStart(2, '0')}`
      const row = { id, seed_number: seed, lego_index: idx, known_text: r.known, target_text: r.target, phrase_role: r.role,
        position: pos, status: 'draft', introduce: true, connected_lego_ids: [],
        metadata: { format: 'build_use', source: SOURCE }, word_count: r.target.length }
      if (Number.isInteger(r.syll)) row.target_syllable_count = r.syll
      const lk = norm(lego.known_text), k = norm(r.known)
      row.lego_position = k === lk || k.startsWith(lk + ' ') ? 'start' : k.endsWith(' ' + lk) ? 'end' : 'middle'
      if (dz) {
        try {
          const dec = dz.decomposeAnchored(r.target, vocab, { lego_id: lego.lego_id || b, target_text: lego.target_text, known_text: lego.known_text }, course)
          if (dec && dec.kind !== 'error' && Array.isArray(dec.blocks)) {
            row.decomposition = dec.blocks
            row.lego_count = new Set(dec.blocks.filter((x) => x.legoId && !x.isGhost).map((x) => x.legoId)).size || 1
          }
        } catch { /* no tiles: the row still plays; tiles are refreshed by the course's own refresh pass */ }
      }
      ops.push(changeset.op('phrase.insert', { row, why: r.why }))
      plannedIds.push(id)
    }
  }

  fs.mkdirSync(outDir, { recursive: true })
  const csFile = path.join(outDir, `${course}.changeset.jsonl`)
  changeset.write(csFile, { course, job: JOB, why: 'Italian thin-basket fill, TEXT ONLY (no audio): new BUILD/USE rows + plan deletes/re-says; baskets that changed since the 7 Dec copy are held', source: `${path.basename(copyFile)} (plan copy ssi_copy_20261207t033000z) pre-checked against live read ${path.basename(liveFile)}`, kai_go: 'Kai YES 8 Dec 16:11Z: Apply the Italian thin-basket fill to all three courses, text only? Y' }, ops)
  const heldFile = path.join(outDir, `${course}.held.json`)
  fs.writeFileSync(heldFile, JSON.stringify({ course, built_at: new Date().toISOString(), live_read: path.basename(liveFile), held }, null, 1) + '\n')
  const count = (n) => ops.filter((o) => o.op === n).length
  console.log(JSON.stringify({ course, changeset: csFile, ops: ops.length, inserts: count('phrase.insert'), deletes: count('phrase.delete'), updates: count('phrase.update') + count('lego.update'),
    held: held.length, held_baskets: new Set(held.map((h) => h.basket)).size, fill_rows: (fill.rows || []).length, fill_ops: (fill.ops || []).length }))
}

function readback(csFile, liveFile) {
  const { header, ops } = changeset.read(csFile)
  const live = indexCourse(JSON.parse(fs.readFileSync(liveFile, 'utf8')))
  const rows = new Map()
  for (const list of live.baskets.values()) for (const p of list) rows.set(p.id, p)
  const out = { course: header.course, insert_present: 0, insert_missing: [], delete_gone: 0, delete_still_there: [], update_set: 0, update_not_set: [] }
  for (const o of ops) {
    if (o.op === 'phrase.insert') {
      const p = rows.get(o.row.id)
      if (p && p.known_text === o.row.known_text && p.target_text === o.row.target_text) out.insert_present++; else out.insert_missing.push(o.row.id)
    } else if (o.op === 'phrase.delete') {
      if (rows.has(o.phrase_id)) out.delete_still_there.push(o.phrase_id); else out.delete_gone++
    } else if (o.op === 'phrase.update') {
      const p = rows.get(o.phrase_id)
      if (p && Object.entries(o.set).every(([c, v]) => same(p[c], v))) out.update_set++; else out.update_not_set.push(o.phrase_id)
    } else if (o.op === 'lego.update') {
      const l = live.legos.get(String(o.lego_id).slice(0, 8))
      if (l && Object.entries(o.set).every(([c, v]) => same(l[c], v))) out.update_set++; else out.update_not_set.push(o.lego_id)
    }
  }
  console.log(JSON.stringify(out))
}

if (require.main === module) {
  const [mode, ...a] = process.argv.slice(2)
  if (mode === 'build' && a.length === 5) build(...a)
  else if (mode === 'readback' && a.length === 2) readback(...a)
  else { console.error('usage: build <course> <fill.json> <copy dump.json> <live seeds.json> <outdir> | readback <changeset.jsonl> <live seeds.json>'); process.exit(1) }
}
module.exports = { indexCourse, basketDrift, basketOf }
