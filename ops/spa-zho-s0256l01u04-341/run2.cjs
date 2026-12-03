#!/usr/bin/env node
'use strict'
// cs #341: render + fill-only link for spa_for_zho S0256L01U04 (known, target1, target2). Popty routes only.  node run.cjs dry|real
const fs = require('fs'), path = require('path')
const { approvalHeaders } = require('../../services/shared/approval-origin.cjs')
const mode = process.argv[2], API = 'http://localhost:3470', C = 'spa_for_zho', P = 'spa_for_zho:S0256L01U04'
const slots = [
  { role: 'target1', text: 'creo que estaré listo para hacer eso' },
  { role: 'target2', text: 'creo que estaré listo para hacer eso' }]
const KNOWN = '我觉得我会准备好做那个'
const PURPOSE = 'cs #341: S0256L01U04 Chinese rewritten to match the Spanish (Kai yes 3 Dec 13:01Z); fill known + silent targets'
const post = async (url, body, hdr = {}) => { const r = await fetch(API + url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'kai-341-spa-zho-s0256', ...hdr }, body: JSON.stringify(body) }); let j; try { j = await r.json() } catch { j = { ok: false } } return { status: r.status, ...j } }
;(async () => {
  for (const s of slots) {
    const body = { courseCode: C, role: s.role, text: s.text, knownText: KNOWN, purpose: PURPOSE, job: '#341', dryRun: mode === 'dry', approval: 'kai:2026-12-03:standing re-record grant 10:41Z, restated for cs #341 target slots (EXISTS_IN_LANGUAGE, other-course clip only)' }
    const r = await post('/api/audio/render', body, approvalHeaders(body))
    const rec = { at: new Date().toISOString(), role: s.role, text: s.text, render: r }
    if (mode === 'real' && r.ok && r.audioId) {
      const l = await post(`/api/production/${C}/link-clip`, { links: [{ phraseId: P, role: s.role, audioId: r.audioId }] })
      rec.link = l
    }
    fs.appendFileSync(path.join(__dirname, mode + '.jsonl'), JSON.stringify(rec) + '\n')
    console.log(s.role, r.status, r.code || '', r.source || '', r.charsSpent ?? r.wouldSpendChars ?? '', r.voiceId || '', r.audioId || '', (r.error || '').slice(0, 150), rec.link ? JSON.stringify(rec.link).slice(0, 200) : '')
    if (!r.ok) break
  }
})()
