#!/usr/bin/env node
/**
 * File the two approved listening cues (Catrin's English voice, natural speed) on every Welsh course, through POST /api/audio/render
 * adoptS3Key (cs #869). Renders nothing and spends nothing: it files the exact takes Tom heard. The course and clip list is
 * services/shared/adopt-exception-welsh-listening-cues-869.json; the route refuses a real run while its `approved` is null.
 * Each line also says what the course had before: `new` = no cue there, `existing` = one was there and is kept.
 * A course that already has a cue keeps it, so a repeated run is safe. course_audio is read live by the learning app, on
 * staging and production alike, so --apply reaches learners on the released courses at once.
 *
 *   node tools/audio/file-welsh-listening-cues.cjs            dry run
 *   node tools/audio/file-welsh-listening-cues.cjs --apply    file them
 */
const { courseCodes, clips } = require('../../services/shared/adopt-exception-welsh-listening-cues-869.json')
const base = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
const dryRun = !process.argv.includes('--apply')

;(async () => {
  let failed = 0
  for (const courseCode of courseCodes) {
    for (const { key, role, text } of clips) {
      const r = await fetch(`${base}/api/audio/render`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-agent-id': process.env.AGENT_ID || process.env.USER || 'unknown-agent' },
        body: JSON.stringify({ courseCode, role, text, adoptS3Key: key, purpose: 'Welsh listening cues in Catrin\'s voice (cs #869)', job: '#869', dryRun }),
      })
      const out = await r.json().catch(() => ({}))
      if (!r.ok || !out.ok) failed++
      console.log([courseCode, role, r.status, out.source || out.code || '', r.ok ? (out.existing ? 'existing' : 'new') : '', out.audioId || '', out.s3Key || '', out.durationMs || '', out.error || ''].join('\t'))
    }
  }
  process.exit(failed ? 2 : 0)
})().catch((e) => { console.error(e.message); process.exit(2) })
