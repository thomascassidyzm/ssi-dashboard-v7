#!/usr/bin/env node
/**
 * pod3-create-body — the request body for POST /api/admin/pods/<course>/pod-3/create-authored, built from the approved
 * Pod 3 file docs/pods/pod3/pod3-cym_<n|s>.cjs (cs #947·AO; the Pod 2 tool, tools/pods/pod2-create-body.cjs, is the
 * precedent). No I/O beyond reading that file and printing JSON; the write is the route's, through
 * tools/agent-admin/call.cjs --key pods.
 *
 *   node tools/pods/pod3-create-body.cjs --dialect=n --scenes=1 --first > body.json      # scene 1 only, creates the pod
 *   node tools/pods/pod3-create-body.cjs --dialect=n --scenes=2-10 --append > body.json  # the rest, appended
 *   (add --apply to set "apply": true; without it the route answers a dry run)
 *
 * CASTING (Aran's brief, 2026-12-04): North f -> Catrin, m -> Aran; South f -> Eleri, m -> Dan. Each named character is its
 * own speaker key, so one can move to another voice later without touching a line. Sex per character is the declared cast
 * in services/voice-engine/pod-declared-cast.cjs, so the booth and the pod row cannot disagree.
 */
'use strict'
const path = require('path')
const { DECLARED_POD_CASTS } = require(path.join(__dirname, '..', '..', 'services', 'voice-engine', 'pod-declared-cast.cjs'))

const arg = (n) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=')[1] : null }
const dialect = arg('dialect')
if (dialect !== 'n' && dialect !== 's') { console.error('--dialect=n|s required'); process.exit(64) }
const pod = require(path.join(__dirname, '..', '..', 'docs', 'pods', 'pod3', `pod3-cym_${dialect}.cjs`))
if (pod.status !== 'approved-aran-2026-12-04') { console.error(`refusing: ${pod.course} file status is ${pod.status}`); process.exit(1) }

const VOICES = {
  n: { f: { voiceId: 'human_catrinlliar_cym_n', voiceName: 'Catrin' }, m: { voiceId: 'human_aran_cym_n', voiceName: 'Aran' } },
  s: { f: { voiceId: 'human_eleri_cym_s', voiceName: 'Eleri' }, m: { voiceId: 'human_dan_cym_s', voiceName: 'Dan' } },
}[dialect]
const CAST = DECLARED_POD_CASTS[`${pod.course}:pod-3`]
if (!CAST) { console.error(`no declared cast for ${pod.course}:pod-3`); process.exit(1) }
const APPROVED_BY = 'Aran 2026-12-04 13:00Z after reading /d/fa75f8eb ("the pod3 Welsh looks fine"); #378·AN drafts as revised in 6a1190dc4'

const [lo, hi] = String(arg('scenes') || '1-10').split('-').map(Number)
const sHi = hi || lo
const speakers = {}
for (const [name, sex] of Object.entries(CAST)) speakers[name] = { sex, ...VOICES[sex] }
const scenes = new Map(pod.scenes.map((s) => [s.number, s]))
const lines = pod.lines.filter((l) => l.scene >= lo && l.scene <= sHi).map((l) => {
  const sc = scenes.get(l.scene)
  return { id: l.id, scene: l.scene, line: l.line, speaker: l.speaker, target_text: l.welsh, known_text: l.english, beat_label: `${sc.label} · ${sc.title} · ${sc.level}` }
})
const unknown = [...new Set(pod.lines.map((l) => l.speaker))].filter((s) => !CAST[s])
if (unknown.length) { console.error(`uncast speakers: ${unknown.join(', ')}`); process.exit(1) }
const sceneNames = {}
for (const s of pod.scenes) sceneNames[String(s.number)] = s.title

process.stdout.write(JSON.stringify({
  title: 'Pod 3',
  podOrder: 3,
  approvedBy: APPROVED_BY,
  speakers,
  sceneNames,
  lines,
  ...(process.argv.includes('--first') ? { firstPart: true } : {}),
  ...(process.argv.includes('--append') ? { append: true } : {}),
  apply: process.argv.includes('--apply'),
}))
