'use strict'
/**
 * FILL-ONLY guard on courses.voice_config casting (cs #828·AS, Aran Y 2026-12-09).
 *
 * Why: on 2026-12-09 a bulk "match v2 to v1" settings copy (#501·AS) wrote
 * v1 South's EMPTY cast over cym_sv2_for_eng (Dan target1 / Eleri target2),
 * and the Dan and Eleri booths silently showed no South lines overnight.
 *
 * Rule: a write may FILL an empty role, never change or blank a role that is
 * already cast, unless that role is named in `overwrite` (e.g. ['target1']).
 * Pure: no DB. saveVoiceConfig applies it; tools print `formatDiff`.
 */

const ROLES = ['known', 'target1', 'target2', 'presentation']

function voiceOf(cfg, role) {
  const v = cfg && cfg.voices && cfg.voices[role]
  return (v && typeof v.voiceId === 'string' && v.voiceId.trim()) || ''
}

function podCastOf(cfg) {
  const p = cfg && cfg.podCast
  return p && typeof p === 'object' && Object.keys(p).length ? p : null
}

/** Every role (plus podCast) whose value differs: [{ field, before, after }] */
function castDiff(before, after) {
  const out = []
  for (const role of ROLES) {
    const b = voiceOf(before, role), a = voiceOf(after, role)
    if (b !== a) out.push({ field: role, before: b || null, after: a || null })
  }
  const bp = podCastOf(before), ap = podCastOf(after)
  if (JSON.stringify(bp) !== JSON.stringify(ap)) {
    out.push({ field: 'podCast', before: bp ? Object.keys(bp).length + ' entries' : null, after: ap ? Object.keys(ap).length + ' entries' : null })
  }
  return out
}

/**
 * Apply fill-only. Returns { config, changes, kept } where `config` is `after`
 * with every set-and-not-overwritable role restored from `before`, `changes`
 * is what will actually change, `kept` what was refused (and why).
 */
function fillOnly(before, after, overwrite = []) {
  const allow = new Set((overwrite || []).map(String))
  const config = { ...after, voices: { ...((after && after.voices) || {}) } }
  const kept = []
  for (const role of ROLES) {
    const b = voiceOf(before, role), a = voiceOf(after, role)
    if (b && b !== a && !allow.has(role)) {
      config.voices[role] = before.voices[role]
      kept.push({ field: role, before: b, refused: a || null })
    }
  }
  if (podCastOf(before) && !allow.has('podCast')) {
    const ap = podCastOf(after)
    if (JSON.stringify(podCastOf(before)) !== JSON.stringify(ap)) {
      // podCast is merged additively elsewhere (pods-router PUT /cast); a whole-config
      // write may add keys but never drop or replace one already set.
      config.podCast = { ...(ap || {}), ...before.podCast }
      kept.push({ field: 'podCast', before: Object.keys(before.podCast).length + ' entries', refused: 'replace' })
    }
  }
  return { config, changes: castDiff(before, config), kept }
}

/** Plain lines: "cym_sv2_for_eng target1: Dan -> none" */
function formatDiff(courseCode, changes, kept = [], names = {}) {
  const n = (v) => (v == null ? 'none' : names[v] || v)
  const lines = changes.map(c => `${courseCode} ${c.field}: ${n(c.before)} -> ${n(c.after)}`)
  for (const k of kept) lines.push(`${courseCode} ${k.field}: KEPT ${n(k.before)} (refused ${n(k.refused)}; name it in --overwrite to change)`)
  if (!lines.length) lines.push(`${courseCode}: no cast change`)
  return lines
}

module.exports = { ROLES, castDiff, fillOnly, formatDiff, voiceOf }
