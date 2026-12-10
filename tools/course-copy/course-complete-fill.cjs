#!/usr/bin/env node
'use strict'
// tools/course-copy/course-complete-fill.cjs — the FILL half of Popty's course-completeness stage (cs #115·AT).
//
// Tom 2026-12-09: "if there's no introductions for some items then Popty should build them, systematically / we
// shouldn't ever be doing anything OUTSIDE the Popty system". Replaces the ad-hoc #66 / #87 fills. Only Popty routes:
//   1. GET  /api/production/:course/completeness?source=<v1>      — the gap list
//   2. known gaps: POST /api/audio/render role=known (library first, spend guard; resolveVoice answers Aran's clone),
//      then POST /api/production/:course/link-clip (fill-only, text-checked)
//   3. intro gaps (Welsh v2): POST /api/audio/render role=presentation wovenIntro — Tom-approved #282 method: real Aran carriers + clone English
//      + real "is", Resemble on Holmes, no Welsh (services/shared/welsh-approved-intro.cjs), linked fill-only by the route
//   4. GET completeness again — before/after
// A guard refusal (402 etc.) stops the run: the refusal is the answer. INTRO_WAITING is a per-LEGO answer (a piece is
// not recorded) — listed, never retried. Target gaps are listed for the booth/clone decision, never rendered here.
// DRY RUN unless --apply.
//   node tools/course-copy/course-complete-fill.cjs --course cym_nv2_for_eng --source cym_n_for_eng [--apply] [--max-chars 60000] [--only known|intro]
const { humanIntroText } = require('../../services/shared/human-intro-splice.cjs')
const { seedPositionOfSlot } = require('../../services/shared/aran-clone-standin.cjs')
const { COURSES: WOVEN, introText } = require('../../services/shared/welsh-approved-intro.cjs')

const BASE = process.env.POPTY_URL || 'http://localhost:3470'
const AGENT = 'cs-115-course-complete-fill'
const PURPOSE = 'course-completeness fill (cs #115·AT): the cloned course lacks this piece its source has; fill-only'

// A deploy drain answers 503 POPTY_RESTARTING ("nothing was rendered, applied or spent: send this same
// call again"), and while the unit restarts the socket refuses (the request never arrived). Both mean
// the call never ran, so wait and send it again; any other failure still stops the run.
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
async function api(path, body) {
  for (let wait = 0; wait < 60; wait++) {
    let res
    try { res = await apiOnce(path, body) } catch (e) {
      if (e?.cause?.code !== 'ECONNREFUSED') throw e
      await pause(15000); continue
    }
    if (res.status === 503 && res.body?.code === 'POPTY_RESTARTING') { await pause(Math.min(120, res.body.retryAfterS || 60) * 1000); continue }
    return res
  }
  throw new Error('Popty stayed restarting for too long; nothing further sent')
}

async function apiOnce(path, body) {
  const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(300000),
    headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, ...(body ? { body: JSON.stringify(body) } : {}) })
  let j = null; try { j = await r.json() } catch { j = { error: `non-JSON ${r.status}` } }
  return { status: r.status, body: j }
}

const summary = (c) => ({ rounds: c.rounds.rounds, withGaps: c.rounds.roundsWithGaps, bySlot: c.rounds.bySlot, courseGaps: c.courseGaps })

async function fill({ course, source, apply, maxChars, only, log, concurrency = 4 }) {
  const before = await api(`/api/production/${course}/completeness?source=${source}`)
  if (before.status !== 200) throw new Error(`completeness check failed: ${JSON.stringify(before.body)}`)
  const gaps = before.body.rounds.gaps
  const out = { known: { rendered: 0, library: 0, linked: 0, chars: 0 }, intro: { stitched: 0, waiting: [], refused: null }, stopped: null,
    targetGaps: gaps.filter((g) => g.missing.includes('target1') || g.missing.includes('target2')).map((g) => `${g.legoId} ${g.missing.filter((s) => s.startsWith('target')).join('+')}`) }

  if (only !== 'intro') {
    for (const g of gaps.filter((x) => x.missing.includes('known') && x.knownText)) {
      if (out.known.chars + g.knownText.length > maxChars) { out.stopped = `--max-chars ${maxChars} reached`; break }
      const r = await api('/api/audio/render', { courseCode: course, role: 'known', language: 'eng', text: g.knownText,
        seedPosition: seedPositionOfSlot({ target: 'lego', legoId: g.legoId }) || undefined, purpose: PURPOSE, dryRun: !apply })
      log({ step: 'known', legoId: g.legoId, status: r.status, body: r.body })
      if (r.status < 200 || r.status >= 300) { out.stopped = `render refused ${g.legoId}: ${r.status} ${r.body.code || r.body.error}`; break }
      out.known.chars += r.body.charsSpent || 0
      if (r.body.source === 'library' || r.body.libraryHit) out.known.library++; else out.known.rendered++
      if (!apply || !r.body.audioId) continue
      const l = await api(`/api/production/${course}/link-clip`, { links: [{ legoId: g.legoId, role: 'known', audioId: r.body.audioId }], dryRun: false })
      log({ step: 'link', legoId: g.legoId, status: l.status, body: l.body })
      if (l.status >= 200 && l.status < 300) out.known.linked++
    }
  }

  if (only !== 'known' && !out.stopped && WOVEN.includes(course)) {
    // Every Welsh v2 LEGO lacking an intro (woven inventory, drafts included) plus the played-round gaps, once each.
    const inv = await api(`/api/production/${course}/welsh-woven-audio-slots`)
    const introGaps = new Map(gaps.filter((x) => x.missing.includes('intro')).map((g) => [g.legoId, g]))
    for (const row of [...((inv.body && inv.body.slots) || []), ...((inv.body && inv.body.oldNorth) || [])]) {
      if (row.missing.includes('presentation') && row.known_text && !introGaps.has(row.lego_id)) introGaps.set(row.lego_id, { legoId: row.lego_id, knownText: row.known_text })
    }
    await parallelEach([...introGaps.values()], concurrency, async (g) => {
      if (out.intro.refused) return
      let r
      // ENHANCER_BUSY: Holmes is mid-inference (one at a time); nothing was stored, so wait and send again.
      for (let tries = 0; tries < 120; tries++) {
        r = await api('/api/audio/render', { courseCode: course, role: 'presentation', legoId: g.legoId, wovenIntro: true,
          text: introText(g.knownText), purpose: PURPOSE, dryRun: !apply })
        if (r.body.code !== 'ENHANCER_BUSY') break
        await pause(20000)
      }
      log({ step: 'intro', legoId: g.legoId, status: r.status, body: r.body })
      if (r.status >= 200 && r.status < 300) { out.intro.stitched++; return }
      if (r.body.code === 'INTRO_WAITING') { out.intro.waiting.push(`${g.legoId}: ${(r.body.waitingOn || []).map((w) => w.kind).join('+') || r.body.error}`); return }
      out.intro.refused = `${g.legoId}: ${r.status} ${r.body.code || r.body.error}`
    })
  }

  const after = await api(`/api/production/${course}/completeness?source=${source}&gaps=0`)
  return { course, source, apply, before: summary(before.body), after: after.status === 200 ? summary(after.body) : after.body, ...out }
}

async function parallelEach(items, concurrency, fn) {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 16) throw new Error('concurrency must be 1..16')
  let index = 0
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) await fn(items[index++])
  }))
}

async function main() {
  const a = process.argv.slice(2)
  const opt = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d)
  const fs = require('node:fs')
  const logPath = opt('--log', null)
  const r = await fill({ course: opt('--course'), source: opt('--source'), apply: a.includes('--apply'), maxChars: Number(opt('--max-chars', 60000)),
    concurrency: Number(opt('--concurrency', 4)), only: opt('--only', null), log: (row) => { if (logPath) fs.appendFileSync(logPath, JSON.stringify({ at: new Date().toISOString(), ...row }) + '\n') } })
  console.log(JSON.stringify({ ...r, intro: { ...r.intro, waitingCount: r.intro.waiting.length, waiting: r.intro.waiting.slice(0, 30) } }, null, 2))
}
module.exports = { fill, parallelEach }
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1) })
