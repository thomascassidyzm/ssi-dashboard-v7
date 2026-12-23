'use strict'
// The voice option, and a read-only view of the Resemble queue (human-enhancement-runner.cjs does the work).
const express = require('express')
const config = require('../shared/human-enhancement-options.cjs')
const { resolveRecordist } = require('./recordist-queue.cjs')
module.exports = function createRouter({ getDb, requireAdminOrAgent, runner, resolveVoice = resolveRecordist }) {
  const router = express.Router()
  // Only admins or signed, scoped local agents. Booth links cannot change processing or run a batch.
  router.use(async (req, res, next) => {
    try {
      const scope = req.method === 'GET' ? 'takes:read' : req.path === '/options' ? 'voice-slot:write' : 'takes:write'
      if (await requireAdminOrAgent(req, res, scope)) next()
    } catch (e) { res.status(500).json({ error: e.message }) }
  })
  router.get('/options', (req, res) => {
    try { res.json({ voices: config.options(), runtimeEnabled: process.env.POPTY_POST_TRIM_ENHANCE === 'on' }) }
    catch (e) { res.status(503).json({ error: e.message }) }
  })
  router.put('/options', async (req, res) => {
    try {
      const { voiceId, enabled } = req.body || {}
      if (!/^human_[a-z0-9_]+$/.test(voiceId || '') || typeof enabled !== 'boolean') return res.status(400).json({ error: 'human voiceId and boolean enabled required' })
      if (!config.inScope(voiceId)) return res.status(400).json({ error: 'Resemble is for Dan and Eleri only (Tom, 2026-12-23)' })
      const voice = await resolveVoice(getDb(), voiceId)
      if (!voice) return res.status(404).json({ error: 'unknown human voice' })
      res.json({ voices: config.setOption(voice.voiceId, enabled), runtimeEnabled: process.env.POPTY_POST_TRIM_ENHANCE === 'on' })
    } catch (e) { res.status(500).json({ error: e.message }) }
  })
  router.get('/batch', (req, res) => {
    try { res.json(runner.status()) } catch (e) { res.status(503).json({ error: e.message }) }
  })
  // The old client-driven batch (cs #14): one queue now, so a stray caller can never start a second runner.
  router.post(['/batch/plan', '/batch/next'], (req, res) => res.status(410).json({ error: 'the Resemble queue runs inside Popty now (cs #621); GET /batch shows it' }))
  return router
}
