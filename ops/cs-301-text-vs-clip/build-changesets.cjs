#!/usr/bin/env node
'use strict'
/**
 * cs #301 — turn plan.json (+ the night's render answers) into one changeset per course.
 * Writes files only; touches no database. Apply each with
 *   node tools/changeset/apply-changeset.cjs <file> --key kai --agent kai-301 --batch 24
 *
 *   node ops/cs-301-text-vs-clip/build-changesets.cjs [renders.jsonl]
 *
 * renders.jsonl: one line per slot the night rendered/library-linked through POST /api/audio/render:
 *   {"course":"<course>","key":"<row key as in plan.json>","role":"target1|target2","audioId":"<uuid>"}   (no audioId = refused; the slot is held, not linked)
 *
 * Op shapes (services/shared/course-edit-ops.cjs):
 *   clip right  → seed.update target_text (expect the copy's text). The A5 trigger keeps the link because the clip already
 *                 speaks the restored words; the audio.link ops after it re-assert both slots on the same clip.
 *   text right  → audio.link each slot to the new clip, expect = the row's text and the slot's current clip, so a row edited
 *                 since the plan (e.g. by #273·AN tonight) is set aside as drift, never overwritten.
 */
const fs = require('fs')
const path = require('path')
const cs = require('../../services/shared/changeset.cjs')

const dir = __dirname
const plan = JSON.parse(fs.readFileSync(path.join(dir, 'plan.json'), 'utf8'))
const rendersFile = process.argv[2] || path.join(dir, 'renders.jsonl')
const renders = new Map()
if (fs.existsSync(rendersFile)) {
  for (const l of fs.readFileSync(rendersFile, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l); if (r.audioId) renders.set(`${r.course}|${r.key}|${r.role}`, r.audioId)
  }
}

const target = (e) => e.table === 'course_seeds' ? { target: 'seed', seed_number: e.seed }
  : e.table === 'course_legos' ? { target: 'lego', lego_id: e.key.split(':').pop() }
  : { target: 'phrase', phrase_id: e.key }
const slotCol = { target1: 't1_id', target2: 't2_id' }

const byCourse = {}
for (const e of plan) {
  const ops = (byCourse[e.course] ||= [])
  if (e.action === 'restore') {
    if (e.table !== 'course_seeds') throw new Error(`restore of a ${e.table} row is not planned here: ${e.key}`)
    ops.push(cs.op('seed.update', { seed_number: e.seed, set: { target_text: e.new_text }, expect: { target_text: e.row_text } }))
    for (const role of ['target1', 'target2']) {
      const id = e[slotCol[role]]
      if (id) ops.push(cs.op('audio.link', { ...target(e), slot: role, audio_id: id, expect: { target_text: e.new_text, [`${role}_audio_id`]: id } }))
    }
  } else if (e.action === 'revoice') {
    for (const role of ['target1', 'target2']) {
      const id = renders.get(`${e.course}|${e.key}|${role}`)
      if (!id || id === e[slotCol[role]]) continue
      ops.push(cs.op('audio.link', { ...target(e), slot: role, audio_id: id,
        expect: { target_text: e.row_text, [`${role}_audio_id`]: e[slotCol[role]] ?? null } }))
    }
  }
}
for (const [course, ops] of Object.entries(byCourse)) {
  if (!ops.length) continue
  const f = cs.write(path.join(dir, `${course}.changeset.jsonl`), { course, id: `cs301-${course}`, job: '#301 (Kai)',
    why: 'cs #301: settle #290·AN text-vs-clip rows — restore text where the clip is right, link the re-voiced clip where the text is right' }, ops)
  console.log(`${f}\t${ops.length} ops`)
}
