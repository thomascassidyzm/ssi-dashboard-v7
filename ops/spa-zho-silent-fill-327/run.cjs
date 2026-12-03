#!/usr/bin/env node
'use strict'
// cs #327·AO: fill spa_for_zho silent target slots after the #300 aquí fix. Popty routes only (no database access).
//   node run.cjs dry|real [--max N]   env CS_CONV_TOKEN (Kai seat; header only, never argv)
// Render: POST :3470/api/audio/render in the course cast voice (none named), with Kai's standing re-record grant as `approval`
// (verified by Popty against the x-cs-conv seat). Then POST /api/production/spa_for_zho/link-clip fill-only. A refusal is the
// answer: recorded, never retried. Resumable by key. Stops at a try-later answer and at CAP chars.
const fs = require('fs'), path = require('path')
const { approvalHeaders } = require('../../services/shared/approval-origin.cjs')
const mode = process.argv[2]; const max = Number(process.argv.includes('--max') ? process.argv[process.argv.indexOf('--max') + 1] : 1e9)
const DIR = __dirname, API = 'http://localhost:3470', CAP = 3000, C = 'spa_for_zho'
const HELD_ROWS = new Set(['S0256L01U04']) // Chinese/Spanish pair mismatch — held for Kai
const slots = JSON.parse(fs.readFileSync(path.join(DIR, 'live/slots.json'))).filter(s => !s.held.length && !HELD_ROWS.has(s.row))
const log = path.join(DIR, 'results', mode === 'dry' ? 'dry.jsonl' : 'real.jsonl')
const read = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(JSON.parse) : []
const done = new Set(read(log).map(r => r.key))
let spent = read(path.join(DIR, 'results/real.jsonl')).reduce((a, r) => a + (Number(r.render && r.render.charsSpent) || 0), 0)
const PURPOSE = 'cs #327·AO: fill silent target slot after aquí fix (#300·AO, d/b839e358); Kai standing re-record grant 3 Dec 10:41Z'
const post = async (url, body, hdr = {}) => { const r = await fetch(API + url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'kai-327-spa-zho', ...hdr }, body: JSON.stringify(body) }); let j; try { j = await r.json() } catch { j = { ok: false, error: 'non-JSON answer' } } return { status: r.status, ...j } }
;(async () => {
  let sent = 0
  for (const s of slots) {
    const key = `${s.phraseId}|${s.role}`; if (done.has(key)) continue; if (sent >= max) break
    if (mode === 'real' && spent + s.text.length > CAP) { console.log('STOP cap', spent); break }
    const body = { courseCode: C, role: s.role, text: s.text, knownText: s.known, purpose: PURPOSE, job: '#327·AO', dryRun: mode === 'dry', approval: 'kai:2026-12-03:standing re-record grant 10:41Z spa_for_zho aqui follow-up' }
    const r = await post('/api/audio/render', body, approvalHeaders(body)); sent++
    const rec = { at: new Date().toISOString(), key, row: s.row, role: s.role, text: s.text, render: r }
    if (mode === 'real' && r.ok && r.audioId) {
      spent += Number(r.charsSpent) || 0
      const l = await post(`/api/production/${C}/link-clip`, { links: [{ phraseId: s.phraseId, role: s.role, audioId: r.audioId }] })
      const one = (l.results && l.results[0]) || l
      rec.link = { status: l.status, ok: !!(l.ok && one.ok !== false), code: one.code || l.code, changed: one.changed, error: (one.error || l.error) && String(one.error || l.error).slice(0, 300) }
    }
    fs.appendFileSync(log, JSON.stringify(rec) + '\n')
    console.log(s.row, s.role, r.status, r.code || '', r.source || '', r.charsSpent ?? r.wouldSpendChars ?? '', r.voiceId || '', (r.error || '').slice(0, 120), rec.link ? JSON.stringify(rec.link) : '')
    if ([502, 503, 504].includes(r.status) || r.code === 'POPTY_UNAVAILABLE' || r.retryable) { console.log('STOP try-later'); break }
    if (r.code === 'DAILY_TOTAL_CAP') { console.log('STOP cap code'); break }
  }
  console.log('DONE spent', spent)
})()
