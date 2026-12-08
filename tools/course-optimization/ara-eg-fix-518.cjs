'use strict'
/**
 * ara_eg_for_eng fix plan d/39e905a4 (job #518·AQ, for #494·AQ) → changesets (cs #967·AR).
 *
 * Reads files only — the plan markdown and the nightly-copy dump it was written from
 * (ssi_copy_20261207t033000z) — and writes changeset files + a held list. Never connects to anything.
 * The plan names rows by TEXT, not id, so every row is matched against the copy by (known, target);
 * a pair the plan lists a different number of times than the copy holds is HELD, never guessed.
 *
 *   node ara-eg-fix-518.cjs a <plan.md> <dump.json> <outDir>
 *        → A.changeset.jsonl (deletes, text updates, and one GUARD per planned insert), held-a.json, inserts.json
 *   node ara-eg-fix-518.cjs b <plan.md> <dump.json> <outDir>     (after A has run: reads A's .applied.jsonl)
 *        → B.changeset.jsonl (phrase.insert only for inserts whose guard APPLIED), held-b.json
 *
 * Why guards: the edit door checks `expect` on updates/deletes only, never on inserts. A guard is a
 * no-change update on the basket LEGO (and seed, for P26 rows) whose `expect` is the copy's text; it
 * DRIFTs if anyone changed that basket since the copy, and B only inserts where the guard went through.
 *
 * HELD by design (each listed with its reason in held-a.json): new LEGOs and re-cuts (structural / target
 * not spelled out), K23 sense notes and GLOSS rows (presentation audio only, no stored text), F6 position
 * reorders, F8 slots (the plan names no row), F9 is_new flips (canon P25: a not-new LEGO is never flipped
 * back to new), LEGO glosses with brackets (the door refuses NON_EXAMPLE_TEXT).
 */
const fs = require('fs')
const path = require('path')
const cs = require('../../services/shared/changeset.cjs')

const COURSE = 'ara_eg_for_eng'
const JOB = '#967·AR (plan #518·AQ d/39e905a4)'

const normK = (s) => String(s || '').trim().replace(/\s+/g, ' ').replace(/[.?!]+$/, '').toLowerCase()
const normT = (s) => String(s || '').trim().replace(/\s+/g, ' ').replace(/[.?!؟]+$/, '')
const keyOf = (k, t) => `${normK(k)}\u0001${normT(t)}`

/** Split a markdown table line on unescaped pipes. */
function cells(line) {
  const out = []; let cur = ''
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\' && line[i + 1] === '|') { cur += '|'; i++; continue }
    if (line[i] === '|') { out.push(cur.trim()); cur = ''; continue }
    cur += line[i]
  }
  out.push(cur.trim())
  return out
}

function parsePlan(md) {
  const rows = []; let fam = null
  md.split('\n').forEach((line, i) => {
    const h = line.match(/^### (F\d+)/); if (h) { fam = h[1]; return }
    if (!fam || !line.includes('|') || /^-{3}|^\s*current known/.test(line)) return
    const c = cells(line); if (c.length < 3) return
    const m = c[0].match(/^(.*?) → (.*)$/)
    rows.push({ fam, line: i + 1, cur: c[0], known: m ? m[1] : null, target: m ? m[2] : null, fix: c[1], canon: c[2] })
  })
  return rows
}

function indexDump(dump) {
  const phrases = [], legos = [], seeds = new Map()
  for (const s of dump.seeds) {
    seeds.set(s.n, s)
    for (const l of s.legos || []) {
      legos.push({ ...l, seed: s.n })
      for (const p of l.phrases || []) phrases.push({ ...p, lego: l.id, seed: s.n })
    }
  }
  const byKey = new Map()
  for (const p of phrases) {
    if (p.type === 'lego_debut' || p.type === 'component') continue
    const s = seeds.get(p.seed)
    p.isSeedRow = keyOf(p.known, p.target) === keyOf(s.known, s.target)
    const k = keyOf(p.known, p.target); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(p)
  }
  const legoByKey = new Map()
  for (const l of legos) { const k = keyOf(l.known, l.target); if (!legoByKey.has(k)) legoByKey.set(k, []); legoByKey.get(k).push(l) }
  return { phrases, legos, seeds, byKey, legoByKey, legoById: new Map(legos.map((l) => [l.id, l])) }
}

const unq = (s) => s.replace(/^"|"$/g, '')
// Rows of F2 that only make sense once a re-cut LEGO lands (re-cuts are held, so these are held with them).
const RECUT_BLOCK = { from: /^until → لحد$/, to: /^\(new\)$/, lastFix: /NEW_U: maybe she followed me/ }

/** Classify every plan row into an action. */
function classify(rows) {
  const acts = []; let inRecut = false
  for (const r of rows) {
    const f = r.fix, a = { ...r }
    if (r.fam === 'F2' && RECUT_BLOCK.from.test(r.cur) && /^delete/.test(f)) inRecut = true
    if (inRecut) { a.kind = 'held'; a.why = 'depends on a re-cut LEGO (re-cuts held: new target not spelled out in the plan)'; acts.push(a); if (RECUT_BLOCK.lastFix.test(f)) inRecut = false; continue }
    // F3 word headers ("— | REWORD x>y", "— | DELETE", "— | F1", a repeated "— | LEGO known →") carry no row; the rows below do.
    if (!r.known && !/^(FIX|GLOSS|NEWLEGO|NEW LEGO|sense note|new BUILD|reorder)/.test(f) && !/NEW LEGO/.test(f)) { a.kind = 'none'; acts.push(a); continue }
    if (/^keep\b|^KEEP$|^already deleted|^deleted in F4|^row deleted by plan|^covered by F2|^F2$/i.test(f) || /^keep:/.test(f) || /^keep \(already/.test(f)) { a.kind = 'none'; acts.push(a); continue }
    if (/^delete\b|^DELETE$/.test(f) && r.known) { a.kind = 'delete'; acts.push(a); continue }
    let m
    if ((m = f.match(/^CHANGE_K: (.+)$/)) && r.known) { a.kind = 'known'; a.to = m[1].trim(); acts.push(a); continue }
    if ((m = f.match(/^known → "([^"]+)"/)) && r.known) { a.kind = 'known'; a.to = m[1]; acts.push(a); continue }
    if ((m = f.match(/^CHANGE_T: (.+)$/)) && r.known) { a.kind = 'target'; a.to = m[1].trim(); acts.push(a); continue }
    if ((m = f.match(/^target → (.+?) \(/)) && r.known) { a.kind = 'target'; a.to = m[1].trim(); acts.push(a); continue }
    if ((m = f.match(/^LEGO known → "([^"]+)"/)) && r.known) { a.kind = 'legoKnown'; a.to = m[1]; acts.push(a); continue }
    if ((m = f.match(/^FIX (S\d{4}L\d{2})$/))) { a.kind = 'legoFix'; a.lego = m[1]; a.to = (r.canon.match(/→ (\w+)/) || [])[1]; acts.push(a); continue }
    if ((m = f.match(/^seed known → (.+)$/)) && r.known) { a.kind = 'seedKnown'; a.to = m[1].trim(); acts.push(a); continue }
    if ((m = f.match(/^new BUILD: (.+?) → (.+)$/))) { a.kind = 'insertBuild'; a.newK = m[1].trim(); a.newT = m[2].trim(); acts.push(a); continue }
    if (/^add the seed sentence as the last USE/.test(f) && r.known) { a.kind = 'insertSeed'; acts.push(a); continue }
    if (/^ROWS$|^NOTE$|^fix$|^---$/.test(f) || !f) { a.kind = 'none'; acts.push(a); continue }
    a.kind = 'held'
    a.why = /keep both senses|sense note|^GLOSS/.test(f) ? 'K23 sense note / GLOSS: presentation audio only, no stored text to edit'
      : /re-cut/.test(f) ? 're-cut LEGO: target change + tile cascade, new target not spelled out'
      : /NEW LEGO|NEWLEGO/.test(f) ? 'new LEGO: structural, and the plan gives it no debut/BUILD/USE rows (would sit under the P10 floor)'
      : /^reorder/.test(f) ? 'F6 reorder: positions are unique per basket, a swap needs a two-step move; not in this pass'
      : /RE-SAY|LINK existing/.test(f) ? 'F8 silent slot: the plan names no row, only "use / empty ka"'
      : /mark as new|mark not-new/.test(f) ? 'F9 is_new flip: canon P25 (HARD) says a not-new LEGO is never flipped back to new — Kai to rule'
      : /^NEW_[BU]/.test(f) ? 'new row tied to a held re-cut' : 'unrecognised fix text'
    acts.push(a)
  }
  return acts
}

function guardLego(l, why) {
  return cs.op('lego.update', { lego_id: l.id, set: { known_text: l.known }, expect: { known_text: l.known, target_text: l.target }, guard: why })
}
function guardSeed(s, why) {
  return cs.op('seed.update', { seed_number: s.n, set: { known_text: s.known }, expect: { known_text: s.known, target_text: s.target }, guard: why })
}

function buildA(md, dump) {
  const ix = indexDump(dump)
  const acts = classify(parsePlan(md))
  const ops = [], held = [], inserts = [], counts = {}
  const bump = (fam, k) => { counts[fam] = counts[fam] || {}; counts[fam][k] = (counts[fam][k] || 0) + 1 }
  const hold = (a, why, live) => { held.push({ fam: a.fam, line: a.line, row: a.cur, fix: a.fix, why, copy: live || null }); bump(a.fam, 'held') }

  // Row ops: group by (family, pair) to compare how many times the plan lists a pair vs how many rows the copy has.
  const rowActs = acts.filter((a) => ['delete', 'known', 'target'].includes(a.kind))
  const famKey = new Map()
  for (const a of rowActs) { const k = a.fam + '\u0002' + keyOf(a.known, a.target); if (!famKey.has(k)) famKey.set(k, []); famKey.get(k).push(a) }
  // A pair kept elsewhere in the plan (same family) makes a delete/update ambiguous.
  const keptKeys = new Set(acts.filter((a) => a.kind === 'none' && a.known && /^keep/i.test(a.fix)).map((a) => a.fam + '\u0002' + keyOf(a.known, a.target)))
  const touched = new Map() // phrase id → first op claiming it
  for (const [fk, group] of famKey) {
    const key = fk.split('\u0002')[1]
    // The plan may shorten a long target with a leading "…": match on the known and the target's ending.
    let all = ix.byKey.get(key) || []
    if (!all.length && /^…\s*/.test(group[0].target)) {
      const tail = normT(group[0].target.replace(/^…\s*/, ''))
      all = ix.phrases.filter((p) => p.type !== 'lego_debut' && p.type !== 'component' && normK(p.known) === normK(group[0].known) && normT(p.target).endsWith(tail))
    }
    // Seed-sentence rows are never deleted (P26) but do follow a text change.
    const live = group[0].kind === 'delete' ? all.filter((p) => !p.isSeedRow) : all
    const seedRows = all.filter((p) => p.isSeedRow)
    const kinds = new Set(group.map((a) => a.kind + ':' + (a.to || '')))
    if (kinds.size > 1) { group.forEach((a) => hold(a, 'the plan gives this pair two different fixes')); continue }
    if (keptKeys.has(fk)) { group.forEach((a) => hold(a, 'the same pair is also listed as keep in this family — cannot tell which row', live.map((p) => p.id))); continue }
    if (!live.length) { group.forEach((a) => (seedRows.length ? hold(a, 'only the seed-sentence row has this pair; seed rows are always kept') : (bump(a.fam, 'notInCopy'), held.push({ fam: a.fam, line: a.line, row: a.cur, fix: a.fix, why: 'not in the 7 Dec copy (already gone or text differs)', copy: null })))); continue }
    if (group.length < live.length) { group.forEach((a) => hold(a, `plan lists this pair ${group.length}× but the copy has ${live.length} rows — which one is not named`, live.map((p) => p.id))); continue }
    const a = group[0]
    for (const p of live) {
      if (touched.has(p.id)) { const prev = touched.get(p.id); if (prev.kind !== a.kind || prev.to !== a.to) hold(a, `row ${p.id} also claimed by ${prev.fam} with a different fix`); continue }
      touched.set(p.id, a)
      const expect = { known_text: p.known, target_text: p.target }
      if (a.kind === 'delete') ops.push(cs.op('phrase.delete', { phrase_id: p.id, expect, fam: a.fam, line: a.line }))
      else if (a.kind === 'known') ops.push(cs.op('phrase.update', { phrase_id: p.id, set: { known_text: a.to }, expect, fam: a.fam, line: a.line }))
      else ops.push(cs.op('phrase.update', { phrase_id: p.id, set: { target_text: a.to }, expect, fam: a.fam, line: a.line }))
      bump(a.fam, a.kind)
    }
  }

  for (const a of acts) {
    if (a.kind === 'held') { hold(a, a.why); continue }
    if (a.kind === 'legoKnown' || a.kind === 'legoFix') {
      let cand
      if (a.kind === 'legoFix') cand = ix.legoById.has(a.lego) ? [ix.legoById.get(a.lego)] : []
      else { cand = ix.legoByKey.get(keyOf(a.known, a.target)) || []; if (cand.length > 1) cand = cand.filter((l) => l.is_new) }
      if (cand.length !== 1) { hold(a, `LEGO not found uniquely in the copy (${cand.length} matches)`, cand.map((l) => l.id)); continue }
      const l = cand[0]
      if (!a.to) { hold(a, 'no new gloss given'); continue }
      if (/[()[\]/]/.test(a.to)) { hold(a, 'gloss carries brackets/slash; the edit door refuses NON_EXAMPLE_TEXT — Kai to pick a bracket-free gloss', [l.id]); continue }
      ops.push(cs.op('lego.update', { lego_id: l.id, set: { known_text: a.to }, expect: { known_text: l.known, target_text: l.target }, fam: a.fam, line: a.line }))
      bump(a.fam, 'legoKnown')
      continue
    }
    if (a.kind === 'seedKnown') {
      // "fine → تمام | seed known → fine": the seed of that LEGO says the old word; swap it for the LEGO's word.
      const SWAP = { fine: ['great', 'fine'], exciting: ['interesting', 'exciting'] }[a.to]
      const cand = (ix.legoByKey.get(keyOf(a.known, a.target)) || []).filter((l) => l.is_new)
      const s = cand.length === 1 ? ix.seeds.get(cand[0].seed) : null
      if (!SWAP || !s || !new RegExp(`\\b${SWAP[0]}\\b`).test(s.known)) { hold(a, 'seed not found uniquely or does not carry the old word'); continue }
      ops.push(cs.op('seed.update', { seed_number: s.n, set: { known_text: s.known.replace(new RegExp(`\\b${SWAP[0]}\\b`), SWAP[1]) }, expect: { known_text: s.known, target_text: s.target }, fam: a.fam, line: a.line }))
      bump(a.fam, 'seedKnown')
      continue
    }
    if (a.kind === 'insertSeed') {
      const s = [...ix.seeds.values()].find((x) => keyOf(x.known, x.target) === keyOf(a.known, a.target))
      const lego = s && [...(s.legos || [])].filter((l) => l.is_new).pop()
      if (!s || !lego) { hold(a, 'seed not found in the copy, or it has no new LEGO'); continue }
      const L = ix.legoById.get(lego.id)
      if (L.phrases.some((p) => keyOf(p.known, p.target) === keyOf(s.known, s.target))) { hold(a, 'the basket already holds the seed sentence'); continue }
      if (L.phrases.some((p) => normT(p.target) === normT(s.target))) { hold(a, 'P16 collision: the basket already has this Arabic under different English — which English is the course\'s is Kai\'s call', L.phrases.filter((p) => normT(p.target) === normT(s.target)).map((p) => `${p.id} "${p.known}"`)); continue }
      inserts.push({ fam: a.fam, line: a.line, role: 'use', lego: L.id, seed: s.n, known: s.known, target: s.target })
      ops.push(guardLego(L, `insert ${a.fam}:${a.line}`)); ops.push(guardSeed(s, `insert ${a.fam}:${a.line}`))
      bump(a.fam, 'insertPlanned')
      continue
    }
  }

  // F1 new BUILDs: the plan names no LEGO. The home is the new LEGO whose target the row contains and whose
  // BUILDs this plan deletes down to zero. Exactly one such LEGO, or held.
  const deleted = new Set(ops.filter((o) => o.op === 'phrase.delete').map((o) => o.phrase_id))
  const zeroBuild = ix.legos.filter((l) => l.is_new && (l.phrases || []).some((p) => p.type === 'build') && !(l.phrases || []).some((p) => p.type === 'build' && !deleted.has(p.id)))
  for (const a of acts.filter((x) => x.kind === 'insertBuild')) {
    const words = normT(a.newT).replace(/[،,]/g, ' ').split(/\s+/)
    const has = (t) => { const tw = normT(t).replace(/[،,]/g, ' ').split(/\s+/); for (let i = 0; i + tw.length <= words.length; i++) if (tw.every((w, j) => words[i + j] === w)) return true; return false }
    let cand = zeroBuild.filter((l) => has(l.target))
    // A row holding two zero-BUILD LEGOs' Arabic is only legal at the later one (every word taught by then).
    if (cand.length > 1) cand = [cand.reduce((x, y) => (y.seed > x.seed || (y.seed === x.seed && y.idx > x.idx) ? y : x))]
    if (cand.length !== 1) { hold(a, `home LEGO not unique (${cand.length} zero-BUILD LEGOs whose Arabic the row contains)`, cand.map((l) => l.id)); continue }
    const L = cand[0]
    if (L.phrases.some((p) => normT(p.target) === normT(a.newT) && !deleted.has(p.id))) { hold(a, 'the basket already holds this Arabic'); continue }
    inserts.push({ fam: a.fam, line: a.line, role: 'build', lego: L.id, seed: L.seed, known: a.newK, target: a.newT })
    if (!ops.some((o) => o.guard && o.lego_id === L.id)) ops.push(guardLego(L, `insert ${a.fam}:${a.line}`))
    bump(a.fam, 'insertPlanned')
  }
  // Guards for inserts into the same LEGO collapse to one (the first); dedupe seed guards too.
  // Guards go FIRST (before any lego.update in this changeset can change the text they expect), one per LEGO/seed.
  const seen = new Set(); const guards = []
  for (const o of ops) if (o.guard) { const k = o.op + (o.lego_id || o.seed_number); if (!seen.has(k)) { seen.add(k); guards.push(o) } }
  return { ops: guards.concat(ops.filter((o) => !o.guard)), held, inserts, counts }
}

function buildB(dump, inserts, aOps, ledger) {
  const ix = indexDump(dump)
  const okGuard = new Set(), deleted = new Set()
  // Ledger lines are {status, ops: [indices into A's ops]}; a later line for the same op wins.
  const status = new Map(); for (const e of ledger) for (const i of e.ops || []) status.set(i, e.status)
  for (const [i, st] of status) {
    const o = aOps[i] || {}
    if (!['applied', 'already'].includes(st)) continue
    if (o.guard) okGuard.add(o.op + (o.lego_id || o.seed_number))
    if (o.op === 'phrase.delete') deleted.add(o.phrase_id)
  }
  const ops = [], held = [], usedPos = new Map(), usedNum = new Map()
  for (const ins of inserts) {
    const L = ix.legoById.get(ins.lego)
    if (!okGuard.has('lego.update' + L.id) || (ins.role === 'use' && !okGuard.has('seed.update' + ins.seed))) {
      held.push({ ...ins, why: 'guard did not apply: the basket or seed changed since the 7 Dec copy' }); continue
    }
    const live = L.phrases.filter((p) => !deleted.has(p.id))
    const taken = new Set(live.map((p) => p.pos).concat(usedPos.get(L.id) || []))
    let pos
    if (ins.role === 'build') {
      // Take the lowest position a deleted BUILD freed, so the new BUILD sits before the USEs (P9 order).
      const freed = L.phrases.filter((p) => p.type === 'build' && deleted.has(p.id)).map((p) => p.pos).sort((x, y) => x - y).filter((x) => !taken.has(x))
      pos = freed.length ? freed[0] : Math.max(...taken) + 1
    } else pos = Math.max(...taken) + 1
    usedPos.set(L.id, (usedPos.get(L.id) || []).concat(pos))
    const k = ins.role === 'build' ? 'B' : 'U'
    const nums = L.phrases.map((p) => p.id.split(':')[1] || '').filter((id) => id.startsWith(L.id + k)).map((id) => Number(id.slice(L.id.length + 1)) || 0)
    const n = Math.max(0, ...nums, usedNum.get(L.id + k) || 0) + 1
    usedNum.set(L.id + k, n)
    const words = ins.target.split(/\s+/)
    const row = {
      id: `${COURSE}:${L.id}${k}${String(n).padStart(2, '0')}`, seed_number: L.seed, lego_index: L.idx, position: pos, phrase_role: ins.role,
      known_text: ins.known, target_text: ins.target, word_count: ins.target.length, lego_count: words.length, status: 'draft', introduce: true,
      lego_id: L.id, connected_lego_ids: [], lego_position: 'start',
      metadata: { format: 'build_use', source: 'ara-eg-fix-518', job: JOB, why: ins.role === 'use' ? 'P26: the seed sentence in a played basket' : 'P10 floor: BUILD restored after filler deletes', plan_line: ins.line },
    }
    ops.push(cs.op('phrase.insert', { row, fam: ins.fam, line: ins.line }))
  }
  return { ops, held }
}

function main() {
  const [mode, planPath, dumpPath, outDir] = process.argv.slice(2)
  if (!['a', 'b'].includes(mode) || !planPath || !dumpPath || !outDir) throw new Error('usage: ara-eg-fix-518.cjs a|b <plan.md> <dump.json> <outDir>')
  const md = fs.readFileSync(planPath, 'utf8'), dump = JSON.parse(fs.readFileSync(dumpPath, 'utf8'))
  fs.mkdirSync(outDir, { recursive: true })
  const header = { course: COURSE, job: JOB, why: 'apply ara_eg_for_eng fix plan d/39e905a4 against the 7 Dec 03:40Z copy', copy_db: dump.copy_db }
  if (mode === 'a') {
    const r = buildA(md, dump)
    cs.write(path.join(outDir, 'A.changeset.jsonl'), header, r.ops)
    fs.writeFileSync(path.join(outDir, 'held-a.json'), JSON.stringify(r.held, null, 1))
    fs.writeFileSync(path.join(outDir, 'inserts.json'), JSON.stringify(r.inserts, null, 1))
    const byOp = {}; for (const o of r.ops) { const k = o.guard ? o.op + ' (guard)' : o.op; byOp[k] = (byOp[k] || 0) + 1 }
    console.log(JSON.stringify({ ops: r.ops.length, byOp, held: r.held.length, inserts: r.inserts.length, perFamily: r.counts }, null, 1))
  } else {
    const ledgerPath = path.join(outDir, 'A.changeset.jsonl.applied.jsonl')
    const ledger = fs.readFileSync(ledgerPath, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    const inserts = JSON.parse(fs.readFileSync(path.join(outDir, 'inserts.json'), 'utf8'))
    const r = buildB(dump, inserts, cs.read(path.join(outDir, 'A.changeset.jsonl')).ops, ledger)
    cs.write(path.join(outDir, 'B.changeset.jsonl'), header, r.ops)
    fs.writeFileSync(path.join(outDir, 'held-b.json'), JSON.stringify(r.held, null, 1))
    console.log(JSON.stringify({ inserts: r.ops.length, held: r.held.length }, null, 1))
  }
}
module.exports = { parsePlan, classify, buildA, buildB, keyOf }
if (require.main === module) main()
