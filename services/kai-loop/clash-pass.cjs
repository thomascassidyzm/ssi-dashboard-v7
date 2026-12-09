'use strict'
/**
 * THE PRE-APPLY CLASH PASS — Kai's course-build loop, step 4 (cs #619·AR; study d/b462e0bd).
 *
 * Kai's study found three wrong recommendations only because something checked them before they were applied
 * (mex seed 211 LEGO not in its basket; deu seed 83 "dem" cannot stand alone; deu seed 525 "in order" already
 * prompts "in Ordnung"). This pass makes that check standing. Pure over one nightly-copy dump
 * (ops/paid-cleanup-scan-447/copy-read.cjs `dump` shape); it never reads or writes a database.
 *
 * Every planned op is refused when:
 *   (a) ZUT, production direction: its English already prompts ANOTHER target form somewhere in the course.
 *       Same comparison as the LEGO check's "One thing" (normalizeForZUT over known and target). Component rows'
 *       KNOWN side is exempt in both directions (Tom 2026-07-04: a component gloss is a literal tiling slice).
 *   (b) membership: the seed actually says the LEGO / component — normalised contiguous substring
 *       (normalizeForContainment; substring, not word-multiset, because word splits false-positive on inversion and
 *       elision — the 2026-07-04 rescope).
 *   (c) a phrase op's target no longer contains its LEGO (phraseContainsLego, the builder's own containment rule).
 *   (d) parentheses anywhere in the learner-facing text (Tom 2026-07-04: "No parentheses in the course — ever").
 *   (e) a BUILD/USE delete would drop its basket below the builder's floor (phraseFloor) — Tom 2026-06-16:
 *       "FEWER PHRASES IS A FAIL".
 *   (f) a component delete leaves its LEGO with no component the LEGO still contains (cut-it-out needs a sibling
 *       that still teaches the chunk — the 2026-07-04 fix sweep's evidence standard).
 * The edit door itself (POST /api/production/:course/edit-batch) re-checks expect/drift and the structural gate; it
 * runs no ZUT check, so this pass is the ZUT gate for everything the loop applies.
 */
const path = require('path')
const R = path.resolve(__dirname, '../..')
const { normalizeForContainment, normalizeForZUT } = require(R + '/services/course-builder/lib/text-normalization.cjs')
const { isChinese } = require(R + '/services/course-builder/lib/language-config.cjs')
const { phraseFloor } = require(R + '/services/course-builder/lib/phrase-structure.cjs')
const { phraseContainsLego } = require(R + '/services/course-builder/lib/separable-verbs.cjs')

const PAREN = /[()（）[\]]/
const short = (course, id) => String(id || '').replace(course + ':', '')
const squash = (s) => normalizeForContainment(String(s || '')).replace(/\s/g, '')
/** (b) as the rescope defined it: normalised, contiguous, whitespace-insensitive. */
const contains = (whole, part) => { const p = squash(part); return !!p && squash(whole).includes(p) }

/** Index the dump once: who prompts what, and where every row lives. */
function buildIndex(D) {
  const spaceless = isChinese(D.course)
  const zk = (t) => normalizeForZUT(String(t || ''), false)
  const zt = (t) => normalizeForZUT(String(t || ''), spaceless)
  const prompts = new Map() // zk(known) -> Map(zt(target) -> [ids])
  const add = (known, target, id) => {
    const k = zk(known); if (!k || !target) return
    const m = prompts.get(k) || prompts.set(k, new Map()).get(k), t = zt(target)
    m.set(t, [...(m.get(t) || []), id])
  }
  const legoById = new Map(), phraseById = new Map()
  for (const s of D.seeds || []) for (const l of s.legos || []) {
    legoById.set(l.id, { lego: l, seed: s })
    add(l.known, l.target, l.id)
    for (const p of l.phrases || []) {
      const id = short(D.course, p.id)
      phraseById.set(id, { phrase: p, lego: l, seed: s })
      if (p.type === 'build' || p.type === 'use') add(p.known, p.target, id) // components exempt; lego_debut = the LEGO
    }
  }
  return { course: D.course, spaceless, zk, zt, prompts, legoById, phraseById }
}

/** (a) Other target forms this English already prompts, ignoring the rows the op itself replaces. */
function zutClash(ix, known, target, ignoreIds = []) {
  const m = ix.prompts.get(ix.zk(known)); if (!m) return []
  const want = ix.zt(target), ign = new Set(ignoreIds), out = []
  for (const [t, ids] of m) {
    if (t === want) continue
    const left = ids.filter((i) => !ign.has(i))
    if (left.length) out.push({ target: t, ids: left.slice(0, 5) })
  }
  return out
}

/**
 * Check one op against the dump. → { ok, refusals:[{check, detail}] }.
 * Ops are the edit door's own (services/shared/course-edit-ops.cjs): lego.update, phrase.update, phrase.delete.
 * Anything else is refused as unknown — the loop encodes only ruled fix classes.
 */
function checkOp(ix, op) {
  const refusals = [], no = (check, detail) => refusals.push({ check, detail })
  if (op.op === 'lego.update') {
    const hit = ix.legoById.get(op.lego_id)
    if (!hit) return { ok: false, refusals: [{ check: 'exists', detail: `${op.lego_id} is not in the copy` }] }
    const known = op.set.known_text ?? hit.lego.known, target = op.set.target_text ?? hit.lego.target
    const ids = [hit.lego.id]
    for (const c of zutClash(ix, known, target, ids)) no('a_zut', `"${known}" already prompts "${c.target}" (${c.ids.join(', ')})`)
    if (!contains(hit.seed.target, target)) no('b_seed_says_lego', `seed ${hit.seed.n} "${hit.seed.target}" does not say "${target}"`)
    if (PAREN.test(known) || PAREN.test(target)) no('d_parentheses', `"${known}" | "${target}"`)
    if (target !== hit.lego.target) for (const p of hit.lego.phrases || []) {
      if (p.type !== 'build' && p.type !== 'use') continue
      if (!phraseContainsLego({ courseCode: ix.course, seedNumber: hit.seed.n, legoTarget: target, phraseTarget: p.target, baseline: (lt, pt) => contains(pt, lt) }))
        no('c_phrase_has_lego', `${short(ix.course, p.id)} "${p.target}" would no longer contain "${target}"`)
    }
  } else if (op.op === 'phrase.update') {
    const id = short(ix.course, op.phrase_id), hit = ix.phraseById.get(id)
    if (!hit) return { ok: false, refusals: [{ check: 'exists', detail: `${id} is not in the copy` }] }
    const known = op.set.known_text ?? hit.phrase.known, target = op.set.target_text ?? hit.phrase.target
    if (hit.phrase.type === 'component') {
      if (!contains(hit.seed.target, target)) no('b_seed_says_component', `seed ${hit.seed.n} "${hit.seed.target}" does not say "${target}"`)
    } else {
      for (const c of zutClash(ix, known, target, [id])) no('a_zut', `"${known}" already prompts "${c.target}" (${c.ids.join(', ')})`)
      if (!phraseContainsLego({ courseCode: ix.course, seedNumber: hit.seed.n, legoTarget: hit.lego.target, phraseTarget: target,
        baseline: (lt, pt) => contains(pt, lt) })) no('c_phrase_has_lego', `"${target}" does not contain LEGO "${hit.lego.target}"`)
    }
    if (PAREN.test(known) || PAREN.test(target)) no('d_parentheses', `"${known}" | "${target}"`)
  } else if (op.op === 'phrase.delete') {
    const id = short(ix.course, op.phrase_id), hit = ix.phraseById.get(id)
    if (!hit) return { ok: false, refusals: [{ check: 'exists', detail: `${id} is not in the copy` }] }
    const ph = hit.lego.phrases || []
    if (hit.phrase.type === 'build' || hit.phrase.type === 'use') {
      const fl = phraseFloor(hit.seed.n, hit.lego.idx), left = ph.filter((p) => p.type === hit.phrase.type && short(ix.course, p.id) !== id).length
      const need = hit.phrase.type === 'build' ? fl.minBuild : fl.minUse
      if (left < need) no('e_floor', `${hit.lego.id} would keep ${left} ${hit.phrase.type.toUpperCase()} (floor ${need})`)
    } else if (hit.phrase.type === 'component') {
      const sib = ph.filter((p) => p.type === 'component' && short(ix.course, p.id) !== id && contains(hit.lego.target, p.target))
      if (!sib.length) no('f_sibling_teaches', `${hit.lego.id} keeps no component it still contains`)
    } else no('unknown', `refusing to delete a ${hit.phrase.type} row`)
  } else no('unknown', `op ${op.op} is not one the loop plans`)
  return { ok: !refusals.length, refusals }
}

/**
 * The whole pass over a plan. An op that fails and carries `alt` (a re-plan) is tried once more with it; a second
 * failure goes to Kai. → { pass:[op], refused:[{op, refusals, alt_refusals?}] }
 */
function run(D, ops) {
  const ix = buildIndex(D), pass = [], refused = []
  for (const o of ops) {
    const { alt, ...op } = o
    const r = checkOp(ix, op)
    if (r.ok) { pass.push(op); continue }
    if (alt) {
      const r2 = checkOp(ix, alt)
      if (r2.ok) { pass.push(alt); continue }
      refused.push({ op, refusals: r.refusals, alt, alt_refusals: r2.refusals }); continue
    }
    refused.push({ op, refusals: r.refusals })
  }
  return { pass, refused }
}

module.exports = { buildIndex, checkOp, zutClash, contains, run }
