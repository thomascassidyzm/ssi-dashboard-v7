'use strict'
/**
 * PLAN — LEGO check hits → ruled fixes (applied unattended) and cards for Kai (cs #619·AR).
 *
 * The scan is Tom's LEGO check (tools/lego-check/lego-check.cjs, Tom 2026-12-07): Heard / One thing / Parts add up.
 * Only ALREADY-RULED fix classes are applied without Kai; each carries its ruling below. Everything else becomes ONE
 * card in Kai's Y/N queue (state.cjs CLASSES). FIX_CLASSES is also the warn-before-bite definition: change it and the
 * next pass after the change is report-only again until Kai has seen it.
 */
const { contains } = require('./clash-pass.cjs')

const FIX_CLASSES = Object.freeze([
  { id: 'orphan_component_cut', version: 1, auto: true,
    what: 'Parts add up: a component whose target is in neither its LEGO nor its seed, while a sibling component the LEGO does contain still teaches the chunk -> phrase.delete',
    ruling: 'Tom 2026-07-04 component rows must be part of the target sentence; "if in doubt - cut it out" with proof from seed and siblings (fix sweep d10141ed)' },
  { id: 'component_in_seed_not_lego', version: 1, auto: false, card: 2,
    what: 'Parts add up: a component the seed says but its LEGO does not -> Kai decides the delete (it may belong to a neighbouring LEGO)',
    ruling: 'no ruled class; non-derivable delete is Kai\'s' },
  { id: 'silent_lego_audio', version: 1, auto: false, card: 1,
    what: 'Heard: new LEGOs with no audio -> one card per course; Y queues an audio pass (never renders)',
    ruling: 'audio spend is Kai\'s; text now, audio gradually (Kai, study d/b462e0bd); content passes end by QUEUEING audio' },
  { id: 'zut_lego_consolidate', version: 1, auto: false, card: 3,
    what: 'One thing: one English prompts several LEGO forms and every involved seed says one of them -> Y consolidates the LEGOs to it',
    ruling: 'ZUT is production-direction (Tom 2026-06-07); change the LEGO only when the seed sentence agrees (Kai)' },
  { id: 'zut_lego_fork', version: 1, auto: false, card: 5,
    what: 'One thing: each seed says its own form -> a register or sense fork only a native ear settles',
    ruling: 'synonym/register forks are taste calls (pilot d2); tu-first unless context insists (Tom 2026-07-04)' },
])

const firstSeed = (ids) => Math.min(...ids.map((id) => Number(String(id).slice(1, 5)) || 9999))

/**
 * @param D     nightly-copy dump (copy-read.cjs dump shape)
 * @param check the LEGO check's .lego.json ({ hits: { silent_lego, zut_lego, component_not_in_lego } })
 * → { auto: [op], cards: [card] }  — every op is an edit-door op; every card is state.enqueue-ready.
 */
function plan(D, check) {
  const course = D.course, auto = [], cards = []
  const legos = new Map(), seedOf = new Map()
  for (const s of D.seeds) for (const l of s.legos) { legos.set(l.id, l); seedOf.set(l.id, s) }

  // Heard — one card per course, not per LEGO: one decision, "queue audio for these".
  const silent = check.hits.silent_lego || []
  if (silent.length) cards.push({ class: 1, course, key: `${course}:silent:${silent.map((h) => h.id).sort().join(',')}`,
    question: `${course}: ${silent.length} new LEGO${silent.length > 1 ? 's have' : ' has'} no audio. Queue an audio pass for ${silent.length > 1 ? 'them' : 'it'}?`,
    evidence: silent.slice(0, 12).map((h) => `${h.id}: "${h.known}" = "${h.target}"`).concat(silent.length > 12 ? [`and ${silent.length - 12} more`] : []),
    recommendation: 'Y: a silent LEGO cannot be heard; queuing costs nothing until the audio pass is approved', action: { kind: 'queue_audio_pass', reason: `kai-loop: ${silent.length} silent LEGOs` } })

  // Parts add up.
  for (const h of check.hits.component_not_in_lego || []) {
    const s = seedOf.get(h.lego), l = legos.get(h.lego); if (!s || !l) continue
    const op = { op: 'phrase.delete', phrase_id: `${course}:${h.id}` }
    const why = `${h.id} "${h.known}" = "${h.target}" sits under ${h.lego} "${l.target}"; seed ${s.n}: "${s.target}"`
    if (!contains(s.target, h.target)) auto.push({ ...op, _class: 'orphan_component_cut', _why: why })
    else cards.push({ class: 2, course, key: `${course}:comp:${h.id}`, question: `${course}: delete component ${h.id} "${h.target}"? The seed says it but its LEGO "${l.target}" does not.`,
      evidence: [why, `siblings: ${(l.phrases || []).filter((p) => p.type === 'component').map((p) => `"${p.target}"`).join(', ') || 'none'}`],
      recommendation: 'N: the seed says it, so it probably tiles a neighbouring LEGO; re-file it rather than delete', ops: [op] })
  }

  // One thing.
  for (const z of check.hits.zut_lego || []) {
    const all = z.targets.flatMap((t) => t.legos)
    const seedsSay = (target) => !!target && all.every((id) => seedOf.get(id) && contains(seedOf.get(id).target, target))
    // The form every involved seed says, preferring the one taught first (earliest seed).
    const ok = z.targets.filter((t) => seedsSay(legos.get(t.legos[0])?.target || ''))
      .sort((a, b) => firstSeed(a.legos) - firstSeed(b.legos))[0]
    const ev = z.targets.map((t) => `${t.legos.map((id) => `${id} "${legos.get(id)?.target}" (seed: "${seedOf.get(id)?.target}")`).join('; ')}`)
    if (ok) {
      const keep = legos.get(ok.legos[0]).target
      const ops = z.targets.filter((t) => t !== ok).flatMap((t) => t.legos)
        .map((id) => ({ op: 'lego.update', lego_id: id, set: { target_text: keep }, expect: { target_text: legos.get(id).target } }))
      cards.push({ class: 3, course, key: `${course}:zut:${z.known}`, question: `${course}: "${z.known}" prompts ${z.targets.length} LEGO forms. Make ${ops.length > 1 ? 'them all' : 'it'} "${keep}"?`,
        evidence: ev.concat(['each involved seed says it; this changes the LEGO rows only, the phrases of each changed LEGO are re-checked before apply']),
        recommendation: `Y: every involved seed says "${keep}", taught first at seed ${firstSeed(ok.legos)}`, ops })
    } else {
      cards.push({ class: 5, course, key: `${course}:zut:${z.known}`, question: `${course}: "${z.known}" prompts ${z.targets.length} forms and each seed says its own. Is this a genuine register or sense split the English should carry?`,
        evidence: ev, recommendation: 'Y: the seeds disagree, so consolidating would break one of them; a builder rewords the later LEGO\'s English' })
    }
  }
  return { auto, cards }
}

module.exports = { FIX_CLASSES, plan }
