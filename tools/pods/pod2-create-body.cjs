#!/usr/bin/env node
/**
 * pod2-create-body — the request body for POST /api/admin/pods/cym_n_for_eng/pod-2/create-authored,
 * built from the approved North file docs/pods/pod2/pod2-cym_n.cjs (job #387·AN). No I/O beyond reading
 * that file and printing JSON; the write is the route's, through tools/agent-admin/call.cjs --key pods.
 *
 *   node tools/pods/pod2-create-body.cjs --scenes=1 --first > body.json      # scene W1 only, creates the pod
 *   node tools/pods/pod2-create-body.cjs --scenes=2-13 --append > body.json  # the rest, appended
 *   (add --apply to set "apply": true; without it the route answers a dry run)
 *
 * CASTING is Aran's, accepted whole on the #373·AN review page (2026-12-01 17:30Z). Each role is its own key.
 */
'use strict'
const path = require('path')
const pod = require(path.join(__dirname, '..', '..', 'docs', 'pods', 'pod2', 'pod2-cym_n.cjs'))

const CATRIN = { voiceId: 'human_catrinlliar_cym_n', voiceName: 'Catrin' }
const ARAN = { voiceId: 'human_aran_cym_n', voiceName: 'Aran' }
const CAST = {
  Anna: 'f', Beth: 'f', Newsreader: 'f', Villager: 'f', Councillor: 'f', Resident: 'f',
  James: 'm', Presenter: 'm', Forecaster: 'm', Reporter: 'm', 'Shop Owner': 'm', Narrator: 'm',
}
const APPROVED_BY = 'Aran 2026-12-01 17:30Z, review page /d/91f324a9 ("Apart from awelog, I was happy with all of that"); W3-07 in his words'

const arg = (n) => { const a = process.argv.find((x) => x.startsWith(`--${n}=`)); return a ? a.split('=')[1] : null }
const [lo, hi] = String(arg('scenes') || '1-13').split('-').map(Number)
const sHi = hi || lo
if (pod.status !== 'approved-aran-2026-12-01') { console.error(`refusing: ${pod.course} file status is ${pod.status}`); process.exit(1) }

const speakers = {}
for (const [name, sex] of Object.entries(CAST)) speakers[name] = { sex, ...(sex === 'f' ? CATRIN : ARAN) }
const scenes = new Map(pod.scenes.map((s) => [s.number, s]))
const lines = pod.lines.filter((l) => l.scene >= lo && l.scene <= sHi).map((l) => {
  const sc = scenes.get(l.scene)
  return { id: l.id, scene: l.scene, line: l.line, speaker: l.speaker, target_text: l.welsh, known_text: l.english, beat_label: `${sc.label} · ${sc.title} · Tier ${sc.tier}` }
})
const unknown = [...new Set(lines.map((l) => l.speaker))].filter((s) => !CAST[s])
if (unknown.length) { console.error(`uncast speakers: ${unknown.join(', ')}`); process.exit(1) }
const sceneNames = {}
for (const s of pod.scenes) sceneNames[String(s.number)] = s.title

process.stdout.write(JSON.stringify({
  title: 'Pod 2',
  podOrder: 2,
  approvedBy: APPROVED_BY,
  speakers,
  sceneNames,
  lines,
  ...(process.argv.includes('--first') ? { firstPart: true } : {}),
  ...(process.argv.includes('--append') ? { append: true } : {}),
  apply: process.argv.includes('--apply'),
}))
