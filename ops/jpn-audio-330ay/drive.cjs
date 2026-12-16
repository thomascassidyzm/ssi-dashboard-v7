#!/usr/bin/env node
// #330·AY driver: voice + link the slots of given jpn_for_eng rows through Popty's routes ONLY
// (POST /api/audio/render, POST /api/production/:course/link-clip). No DB code.
// Per slot: dry run (paced <=95/h) -> real render (approval kai:… only after EXISTS_IN_LANGUAGE,
// per Kai's standing move-off-Azure direction) -> fill-only link. Guards: rendered <= dry-run priced,
// running Cartesia/any chars <= CHAR_CAP, load gate /health must not be red before each slot.
// usage: node drive.cjs slots.json out.jsonl
const fs = require('fs')
const [slotsFile, outFile] = process.argv.slice(2)
const POPTY = 'http://localhost:3470'
const COURSE = 'jpn_for_eng'
const AGENT = process.env.AGENT_ID || 'kai-330ay'
const APPROVAL = 'kai:2026-12-16:jpn_for_eng call A/B fixes - Kai standing direction: move off Azure to the course Cartesia voice'
const CHAR_CAP = Number(process.env.CHAR_CAP || 15000)
const DRY_PER_HOUR = 95
const slots = JSON.parse(fs.readFileSync(slotsFile, 'utf8'))
const done = new Set()
if (fs.existsSync(outFile)) for (const l of fs.readFileSync(outFile, 'utf8').split('\n').filter(Boolean)) { const j = JSON.parse(l); if (j.final) done.add(j.key) }
const log = (o) => fs.appendFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const dryTimes = []
let dryCount = 0, rendered = 0, chars = 0

async function post(path, body, extra = {}) {
  const r = await fetch(POPTY + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, ...extra }, body: JSON.stringify(body) })
  let j; try { j = await r.json() } catch { j = { ok: false, code: 'NON_JSON' } }
  return { status: r.status, j }
}
const { execFileSync } = require('child_process')
function draining() { try { return /DRAINING/.test(execFileSync('node', ['tools/deploy/restart-hold.cjs', 'status'], { encoding: 'utf8', timeout: 30000 })) } catch (e) { return /DRAINING/.test(String(e.stdout || '')) } }
async function gate() {
  for (let i = 0; i < 120 && draining(); i++) await sleep(30000)
  for (let i = 0; i < 60; i++) {
    try { const h = await (await fetch(POPTY + '/health')).json(); const lv = h.dbLoadGate && h.dbLoadGate.level; if (lv && lv !== 'red') return lv } catch {}
    await sleep(30000)
  }
  throw new Error('load gate red/unknown for 30 min')
}
async function paceDry() {
  const now = Date.now(); while (dryTimes.length && now - dryTimes[0] > 3600e3) dryTimes.shift()
  if (dryTimes.length >= DRY_PER_HOUR) { const w = 3600e3 - (now - dryTimes[0]) + 5000; console.log(`pacing ${Math.round(w / 1000)}s`); await sleep(w); return paceDry() }
  dryTimes.push(Date.now()); dryCount++
}
const approvalHdr = () => ({ 'x-cs-conv': process.env.CS_CONV_TOKEN })

;(async () => {
  for (const s of slots) {
    const key = `${s.slot}|${s.role}`
    if (done.has(key)) continue
    await gate()
    const body = { courseCode: COURSE, role: s.role, text: s.text, purpose: `kai #330·AY ${s.call} ${s.slot}`, ...(s.role === 'presentation' ? { legoId: s.legoId } : {}) }
    await paceDry()
    let d = await post('/api/audio/render', { ...body, dryRun: true })
    if (d.status === 503 || d.j.code === 'POPTY_RESTARTING') { log({ key, final: false, stage: 'dry-try-later' }); await sleep(60000); await gate(); d = await post('/api/audio/render', { ...body, dryRun: true }) }
    let approval = null
    if (d.j.code === 'EXISTS_IN_LANGUAGE') {
      await paceDry()
      approval = APPROVAL
      d = await post('/api/audio/render', { ...body, dryRun: true, approval }, approvalHdr())
    }
    if (!d.j.ok) { log({ key, final: true, stage: 'dry', status: d.status, code: d.j.code, error: d.j.error }); if (d.j.code === 'BULK_DRY_RUN_ON_LIVE' || d.j.code === 'DAILY_TOTAL_CAP') process.exit(4); continue }
    const est = d.j.charsSpent || d.j.chars || (d.j.source === 'library' ? 0 : s.text.length)
    if (chars + est > CHAR_CAP) { log({ key, final: false, stage: 'cap', est }); console.log('char cap'); process.exit(5) }
    if (rendered + 1 > dryCount) { console.log('loop guard'); process.exit(6) }
    await gate()
    let r
    for (let t = 0; t < 30; t++) { // TRY-LATER is not a refusal (render.cjs): a drain/restart answers nothing; wait and ask again
      r = await post('/api/audio/render', { ...body, ...(approval ? { approval } : {}) }, approval ? approvalHdr() : {})
      if (!(r.status === 503 || r.status === 502 || r.status === 504 || r.j.code === 'POPTY_RESTARTING')) break
      await sleep(60000); await gate()
    }
    if (!r.j.ok) { log({ key, final: true, stage: 'render', status: r.status, code: r.j.code, error: r.j.error, approval: !!approval }); if (r.j.code === 'DAILY_TOTAL_CAP') process.exit(4); continue }
    rendered++; chars += r.j.charsSpent || 0
    const audioId = r.j.audioId
    let link = null
    if (s.role !== 'presentation' || !r.j.linked) {
      const L = { ...(s.phraseId ? { phraseId: s.phraseId } : { legoId: s.legoId }), role: s.role, audioId }
      link = await post(`/api/production/${COURSE}/link-clip`, { links: [L] })
      const res0 = link.j.results && link.j.results[0]
      if (res0 && res0.code === 'SLOT_FILLED' && approval) {
        const cur = (res0.error.match(/holds (\S+);/) || [])[1]
        if (cur && cur !== audioId) link = await post(`/api/production/${COURSE}/link-clip`, { links: [{ ...L, replace: true, expectCurrent: cur }] })
      }
    }
    const lr = link && link.j.results && link.j.results[0]
    log({ key, final: true, stage: 'done', source: r.j.source, audioId, provider: r.j.provider || null, voiceId: r.j.voiceId || r.j.voice_id || null, charsSpent: r.j.charsSpent || 0, approval: !!approval, link: lr ? { ok: lr.ok, code: lr.code || null, error: lr.error || null } : 'bound-by-render', eventId: link && link.j.eventId || null })
    console.log(key, r.j.source, r.j.charsSpent || 0, lr ? (lr.ok ? 'linked' : lr.code) : 'bound')
  }
  console.log(`DONE dry=${dryCount} rendered=${rendered} chars=${chars}`)
})().catch((e) => { console.error(e); process.exit(1) })
