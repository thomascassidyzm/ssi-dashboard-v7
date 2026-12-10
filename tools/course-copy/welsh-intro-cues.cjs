#!/usr/bin/env node
'use strict'
// API-only fill. No database access; existing intros are preserved.
const fs = require('node:fs')
const { COURSES, cueText } = require('../../services/shared/welsh-intro-cue.cjs')
async function fillOne(course, gap, api, apply) {
  return api('/api/audio/render', { courseCode: course, role: 'presentation', legoId: gap.legoId,
    welshIntroCue: true, text: cueText(gap.knownText), language: 'eng', dryRun: !apply,
    purpose: 'Tom 2026-12-10 emergency: Aran Cartesia English intro only; player supplies Welsh separately' })
}
async function main() {
  const args = process.argv.slice(2), opt = (k, d) => args.includes(k) ? args[args.indexOf(k) + 1] : d
  const concurrency = Number(opt('--parallel', 4)), log = opt('--log')
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8 || !log) throw Error('need --log FILE and --parallel 1..8')
  const api = async (path, body) => {
    const r = await fetch((process.env.POPTY_URL || 'http://localhost:3470') + path, {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(300000),
      headers: { 'Content-Type': 'application/json', 'x-agent-id': 'cs-180-emergency' },
      ...(body ? { body: JSON.stringify(body) } : {}) })
    const j = await r.json()
    if (!r.ok || j.ok === false) throw Error(JSON.stringify({ status: r.status, ...j }))
    return j
  }
  const jobs = [], counts = {}
  for (const course of COURSES) {
    const source = course.replace('v2_', '_')
    const c = await api(`/api/production/${course}/completeness?source=${source}`)
    const gaps = c.rounds.gaps.filter(g => g.missing.includes('intro'))
    counts[course] = { waiting: gaps.length, linked: 0 }
    jobs.push(...gaps.map(gap => ({ course, gap })))
  }
  // Interleave courses so both start filling immediately.
  jobs.sort((a, b) => a.gap.round - b.gap.round)
  let next = 0, stopped = null
  const report = () => console.log(JSON.stringify({ at: new Date().toISOString(), counts, stopped }))
  report()
  const timer = setInterval(report, 15 * 60 * 1000)
  try {
    await Promise.all(Array.from({ length: concurrency }, async () => {
      while (!stopped && next < jobs.length) {
        const { course, gap } = jobs[next++]
        try {
          const result = await fillOne(course, gap, api, args.includes('--apply'))
          fs.appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), course, legoId: gap.legoId, result }) + '\n')
          if (args.includes('--apply') && !result.legoLinked) throw Error('render did not confirm LEGO link')
          if (result.legoLinked) counts[course].linked++
        } catch (e) { stopped = `${course} ${gap.legoId}: ${e.message}` }
      }
    }))
  } finally { clearInterval(timer); report() }
  if (stopped) throw Error(stopped)
}
module.exports = { fillOne }
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1 })
