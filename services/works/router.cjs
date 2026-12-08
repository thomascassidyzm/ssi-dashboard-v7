'use strict'
/**
 * /api/works — the page's door to Kai's works queue (cs #794·AR).
 *
 *   GET  /api/works                       the queue, the allowance line, the last tick, recent log    admin
 *   POST /api/works/request               {"op": "add"|"remove"|"try-again", "course": "<code>"}       admin
 *
 * Reads the state file the tick writes; a POST only drops a request in the inbox the next tick applies (one
 * writer, services/works/state.cjs). Writes no course content: building goes through course-builder's own
 * team-start, from the tick.
 */
const express = require('express')
const S = require('./state.cjs')
const { pace } = require('./pace.cjs')

function createWorksRouter({ requireAdmin }) {
  const r = express.Router()
  r.use(express.json({ limit: '8kb' }))

  r.get('/', async (req, res) => {
    if (!(await requireAdmin(req, res))) return
    let st
    try { st = S.load() } catch (e) { return res.status(500).json({ error: `works state unreadable: ${e.message}` }) }
    let p = null; try { p = pace() } catch {}
    res.json({
      items: st.items.map((i) => ({
        course: i.course, state: i.state, step: i.seeds ?? null, of: i.total ?? null,
        last_progress_at: i.lastSeedAt ? new Date(i.lastSeedAt).toISOString() : null,
        restarts: i.restarts || 0, cause: i.cause || null, parked_on: i.parkedOn || null,
        next_try_at: i.nextTryAt ? new Date(i.nextTryAt).toISOString() : null,
      })),
      allowance: p, pending: S.pending(),
      last_tick_at: st.lastTickAt ? new Date(st.lastTickAt).toISOString() : null,
      last_tick_error: st.lastTickError || null,
      log: (st.log || []).slice(-30).reverse(),
    })
  })

  r.post('/request', async (req, res) => {
    const who = await requireAdmin(req, res); if (!who) return
    const op = String(req.body?.op || ''), course = String(req.body?.course || '')
    if (!['add', 'remove', 'try-again'].includes(op)) return res.status(400).json({ error: 'op is add, remove or try-again' })
    if (!S.COURSE_RE.test(course)) return res.status(400).json({ error: `not a course code: ${course}` })
    S.request(op, course, who.email || who.agent_id || who.id || 'dashboard')
    res.json({ ok: true, note: 'applied by the next tick, within two minutes' })
  })
  return r
}

module.exports = { createWorksRouter }
