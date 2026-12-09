'use strict'
/**
 * /api/kai-loop — Kai's door to his course-build loop (cs #619·AR).
 *
 *   GET  /api/kai-loop                      switch, warn-before-bite, open cards (none Fri-Sun; ?all=1 shows them), last pass
 *   POST /api/kai-loop/switch               {"on": true|false}                          Kai only
 *   POST /api/kai-loop/warning-seen         {}  the warn-only report has been read      Kai only
 *   POST /api/kai-loop/queue/:id            {"answer": "Y"|"N"}                         Kai only
 *   POST /api/kai-loop/courses              {"add": [course], "remove": [course]}       Kai only
 *
 * Reading needs an admin (requireAdmin). Every change needs the Kai-ONLY key (agentAdminIdentity.kaiGoFromRequest:
 * key prefix 'kai', admin:all, agent id "kai-…"), the same proof the edit door accepts as kai_go. Writes no course
 * content: an answered card is acted on by the next loop pass, through the edit door (content-write-surfaces).
 */
const express = require('express')
const S = require('./state.cjs')

function createKaiLoopRouter({ requireAdmin, kaiGoFromRequest }) {
  const r = express.Router()
  r.use(express.json({ limit: '64kb' }))
  const kaiOnly = (req, res) => {
    const kai = kaiGoFromRequest(req)
    if (!kai) res.status(403).json({ error: "Kai's loop is changed only with Kai's own key", code: 'KAI_ONLY' })
    return kai
  }
  const view = (st, all) => ({ switch: st.switch, warn_before_bite: st.bite, asking_day: S.askingDay(),
    open: S.openCards(st, { all }), classes: S.CLASSES, courses: st.courses, checked: st.checked, last: st.last || null })

  r.get('/', async (req, res) => {
    if (!(await requireAdmin(req, res))) return
    res.json(view(S.load(), req.query.all === '1'))
  })
  r.post('/switch', (req, res) => {
    const kai = kaiOnly(req, res); if (!kai) return
    if (typeof req.body?.on !== 'boolean') return res.status(400).json({ error: 'body {"on": true|false}' })
    const st = S.setSwitch(S.load(), req.body.on, kai)
    S.save(st)
    res.json({ ok: true, switch: st.switch, note: req.body.on ? 'the next pass is warn-only: it reports and writes nothing until you mark the warning seen' : 'off: the next pass exits at once' })
  })
  r.post('/warning-seen', (req, res) => {
    const kai = kaiOnly(req, res); if (!kai) return
    const st = S.load(), v = S.warningSeen(st, kai)
    if (!v.ok) return res.status(409).json({ error: v.why })
    S.save(st)
    res.json({ ok: true, warn_before_bite: st.bite })
  })
  r.post('/queue/:id', (req, res) => {
    const kai = kaiOnly(req, res); if (!kai) return
    const st = S.load(), v = S.answer(st, req.params.id, String(req.body?.answer || '').toUpperCase(), kai)
    if (!v.ok) return res.status(v.why === 'no such card' ? 404 : 409).json({ error: v.why })
    S.save(st)
    res.json({ ok: true, card: v.card })
  })
  r.post('/courses', (req, res) => {
    const kai = kaiOnly(req, res); if (!kai) return
    const ok = (c) => typeof c === 'string' && /^[a-z]{3}(_[a-z0-9]+)*_for_[a-z]{3}(_[a-z0-9]+)*$/.test(c)
    const add = (req.body?.add || []).filter(ok), remove = new Set(req.body?.remove || [])
    const st = S.load()
    st.courses = [...new Set([...(st.courses || []), ...add])].filter((c) => !remove.has(c)).sort()
    S.save(st)
    res.json({ ok: true, courses: st.courses })
  })
  return r
}

module.exports = { createKaiLoopRouter }
