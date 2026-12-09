#!/usr/bin/env node
'use strict'
/**
 * Bulk copy of course voice settings (courses.voice_config) from one course to
 * one or more others — THROUGH POPTY'S ROUTE, never the DB (cs #828·AS guard 2).
 *
 * DRY RUN BY DEFAULT: prints a plain before -> after line per course and field
 * against the target's stored config (read via Popty), and sends no write.
 * --apply writes. FILL-ONLY: a role already cast on the target is kept unless
 * named in --overwrite (comma list of known,target1,target2,presentation,podCast).
 *
 *   node tools/course-copy/copy-course-settings.cjs --agent <id> \
 *     --from cym_s_for_eng --to cym_sv2_for_eng[,more] [--overwrite target1] [--apply]
 *
 * Why: #501·AS matched v2 South's settings to v1 and blanked Dan/Eleri (2026-12-09).
 */
const path = require('path')
const { execFileSync } = require('child_process')
const guard = require('../../services/shared/voice-cast-guard.cjs')

const args = process.argv.slice(2)
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined }
const agent = opt('--agent'), from = opt('--from'), to = (opt('--to') || '').split(',').filter(Boolean)
const overwrite = opt('--overwrite') || ''
const apply = args.includes('--apply')
if (!agent || !from || !to.length) {
  console.error('usage: copy-course-settings.cjs --agent <id> --from <course> --to <c1,c2> [--overwrite roles] [--apply]')
  process.exit(64)
}
const call = path.join(__dirname, '..', 'agent-admin', 'call.cjs')
function popty(method, p, body) {
  const a = [call, '--agent', agent, method, p]
  if (body !== undefined) a.push(JSON.stringify(body))
  return JSON.parse(execFileSync('node', a, { encoding: 'utf8' }))
}

const src = popty('GET', `/api/courses/${from}/voice-config`)
const config = src.config || src
let failed = 0
for (const course of to) {
  const q = () => `/api/courses/${course}/voice-config${overwrite ? `?overwrite=${encodeURIComponent(overwrite)}` : ''}`
  const body = { ...config, courseCode: course }
  try {
    // Preview is computed HERE from the target's stored config, so a dry run
    // sends no write at all even to a Popty that predates the guard.
    const before = popty('GET', `/api/courses/${course}/voice-config`)
    const g = guard.fillOnly(before.config || before, body, overwrite.split(',').filter(Boolean))
    for (const l of guard.formatDiff(course, g.changes, g.kept)) console.log(l)
    if (apply) {
      const r = popty('PUT', q(false), body)
      if (!r.castDiff) { failed++; console.error(`${course}: WRITTEN BY A POPTY WITHOUT THE FILL-ONLY GUARD — check it now`) }
      else console.log(`${course}: WRITTEN`)
    }
  } catch (e) { failed++; console.error(`${course}: FAILED ${e.message.split('\n')[0]}`) }
}
if (!apply) console.log('DRY RUN — nothing written. Re-run with --apply to write.')
process.exit(failed ? 1 : 0)
