#!/usr/bin/env node
'use strict'
/**
 * Kai's works manager (cs #794·AR) — the tick and its CLI.
 *
 *   node tools/works/works.cjs tick              one pass: apply page requests, observe, decide, act (the timer runs this)
 *   node tools/works/works.cjs list              the queue as the page shows it
 *   node tools/works/works.cjs add <course>...   queue courses (via the inbox: applied by the next tick)
 *   node tools/works/works.cjs remove <course>   take one off
 *   node tools/works/works.cjs try-again <course>
 *   node tools/works/works.cjs pace              the allowance line and how many courses it wants running
 *
 * Talks ONLY to Popty's course-builder HTTP API (:3471) — never the database. Starts and stops go through
 * POST /api/build/team-start and /api/build/stop, the one lane gate every other start uses, so the works
 * manager can never run more builds than the box allows. Decisions: services/works/decide.cjs.
 */
const S = require('../../services/works/state.cjs')
const { decide, bridgeGap } = require('../../services/works/decide.cjs')
const { pace } = require('../../services/works/pace.cjs')

const CB = process.env.POPTY_COURSE_BUILDER_URL || 'http://localhost:3471'
const AGENT = 'works-manager'
const GAP_MS = 10 * 60 * 1000 // a tick gap longer than this is a freeze or an outage, never builder time

async function http(method, path, body) {
  const res = await fetch(CB + path, {
    method, headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, 'x-stopped-by': AGENT },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(150000), // course-builder answers status in 5-60 s while builds run
  })
  let json = null; try { json = await res.json() } catch {}
  return { status: res.status, body: json }
}

async function look(course) {
  const [grid, held] = await Promise.all([http('GET', `/api/build/seed-grid/${course}`), http('GET', `/api/phrases/held/${course}`)])
  if (grid.status !== 200 || !Array.isArray(grid.body?.seeds) || held.status !== 200) throw new Error(`could not read the seed grid / holds for ${course} (${grid.status}/${held.status})`)
  const remaining = grid.body.seeds.filter((s) => s.status === 'empty').map((s) => s.seed)
  const heldSeeds = [...new Set((held.body.holds || []).map((h) => Number(h.seed)))]
  return { remaining, held: heldSeeds.filter((s) => remaining.includes(s)) }
}

async function tick(now = Date.now()) {
  const st = S.load()
  st.lastTickAt = now
  for (const r of S.drainInbox(st, now)) S.note(st, now, r.course, r.result.ok ? null : `${r.op} refused: ${r.result.why}`)

  // Freeze tolerance: a course whose status does not answer is SKIPPED this tick (nothing decided for it, no
  // restart counted). Only when NOTHING answers (the 02:00Z vacuum freeze, an outage) is the whole tick frozen.
  const statuses = {}, unseen = []
  for (const it of st.items) {
    try {
      const r = await http('GET', `/api/build/status/${it.course}`)
      if (r.status !== 200 || !r.body?.progress) throw new Error(`answered ${r.status}`)
      statuses[it.course] = r.body
    } catch (e) { unseen.push(`${it.course} (${e.message})`) }
  }
  if (st.items.length && unseen.length === st.items.length) {
    st.lastTickError = `Popty did not answer for any course; nothing decided this tick`
    S.save(st); console.log(st.lastTickError); return st
  }
  // The gap since the last good tick was not observed: it never counts towards a stall or a backoff.
  if (st.lastTickOkAt && now - st.lastTickOkAt > GAP_MS) {
    st.items = bridgeGap(st.items, now - st.lastTickOkAt - GAP_MS)
    S.note(st, now, null, `resumed after a ${Math.round((now - st.lastTickOkAt) / 60000)} min gap; clocks bridged`)
  }

  const p = pace({ now })
  st.pace = p
  let running = st.items.filter((i) => i.state === 'running').length
  for (let k = 0; k < st.items.length; k++) {
    if (!statuses[st.items[k].course]) continue
    const obs = { status: statuses[st.items[k].course] }
    let d = decide(st.items[k], obs, { now, slotFree: running < p.wanted })
    if (d.action === 'look') {
      try { Object.assign(obs, await look(st.items[k].course)) } catch (e) { S.note(st, now, st.items[k].course, e.message); continue }
      d = decide(st.items[k], obs, { now, slotFree: running < p.wanted })
    }
    const before = st.items[k].state
    st.items[k] = d.item
    S.note(st, now, d.item.course, d.note)
    if (d.action === 'start') {
      const r = await http('POST', `/api/build/team-start/${d.item.course}`, { terminal: 'headless', targetSeeds: d.item.total || null })
      const okWord = r.status === 200 ? 'builder started' : r.status === 202 ? 'queued for a build lane' : r.status === 409 ? 'already building' : `start refused (${r.status}: ${r.body?.error || 'no answer'})`
      S.note(st, now, d.item.course, okWord)
      if (![200, 202, 409].includes(r.status)) d.item.cause = okWord
    } else if (d.action === 'stop') {
      const r = await http('POST', `/api/build/stop/${d.item.course}`)
      S.note(st, now, d.item.course, r.status === 200 ? 'stopped the stalled builder' : `stop answered ${r.status}`)
    }
    if (before !== 'running' && d.item.state === 'running') running++
    if (before === 'running' && d.item.state !== 'running') running--
  }
  st.lastTickOkAt = now; st.lastTickError = unseen.length ? `no answer this check for ${unseen.join(', ')}; skipped, nothing decided for it` : null
  S.save(st)
  return st
}

function show(st) {
  const fmt = (t) => (t ? new Date(t).toISOString().slice(5, 16).replace('T', ' ') + 'Z' : '—')
  if (st.pace) console.log(`allowance ${st.pace.account}: ${st.pace.used}% used, ${st.pace.left}% left, resets ${st.pace.resetAt} — ${st.pace.why}`)
  for (const i of st.items) console.log(`${i.course.padEnd(14)} ${String(i.state).padEnd(8)} ${i.seeds ?? '?'}/${i.total ?? '?'}  last progress ${fmt(i.lastSeedAt || i.lastProgressAt)}  restarts ${i.restarts || 0}${i.cause ? `  — ${i.cause}` : ''}`)
  console.log(`last tick ${fmt(st.lastTickAt)}${st.lastTickError ? ` (${st.lastTickError})` : ''}`)
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2)
  const by = process.env.WORKS_BY || process.env.USER || 'cli'
  if (cmd === 'tick') return show(await tick())
  if (cmd === 'list' || !cmd) return show(S.load())
  if (cmd === 'pace') return console.log(pace())
  if (['add', 'remove', 'try-again'].includes(cmd)) {
    // Through the inbox like the page's buttons, so a hand edit can never race a tick.
    for (const c of args) S.request(cmd, c, by)
    return console.log(`${args.length} request(s) left for the next tick (every 2 min); run "tick" to apply now`)
  }
  console.error('usage: works.cjs tick | list | pace | add <course>... | remove <course> | try-again <course>'); process.exit(2)
}

if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1) })
module.exports = { tick }
