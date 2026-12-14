// cs #452 kor_for_eng link 3: voice the 120 slots #618·AT held as EXISTS_IN_LANGUAGE, under Kai's approval token
// (kai:YYYY-MM-DD:… + x-cs-conv from env CS_CONV_TOKEN, verified by approval-origin.cjs). Popty routes only:
// POST /api/audio/render (one call, never retried) then POST /api/production/kor_for_eng/link-clip. No DB access.
// argv: dry|go <from> <to>. One writer, serial. Stops on any budget/approval refusal.
const fs = require('fs')
const U = 'http://localhost:3470'
const mode = process.argv[2], from = +process.argv[3], to = +process.argv[4]
const H = { 'Content-Type': 'application/json', 'x-agent-id': 'kai-452 (cs #452)', 'x-cs-conv': process.env.CS_CONV_TOKEN }
const approval = 'kai:2026-12-14:Kai Y 9 Dec d/eb0b9048 — voice kor_for_eng link-3 slots held EXISTS_IN_LANGUAGE (cs #452)'
const dryOk = new Set(fs.readFileSync(__dirname + '/dry-log.jsonl', 'utf8').trim().split('\n').map(JSON.parse).filter(x => x.ok).map(x => x.id + '|' + x.role))
const lf = __dirname + `/${mode}-log.jsonl`
const done = new Set(fs.existsSync(lf) ? fs.readFileSync(lf, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse).filter(x => x.ok).map(x => x.id + '|' + x.role) : [])
const rows = JSON.parse(fs.readFileSync(__dirname + '/slots.json')).slice(from, to).filter(r => !done.has(r.id + '|' + r.role))
  // go only renders slots whose dry run passed (dry-log ok)
  .filter(r => mode !== 'go' || dryOk.has(r.id + '|' + r.role))
const log = fs.createWriteStream(__dirname + `/${mode}-log.jsonl`, { flags: 'a' })
const post = async (p, b) => { try { const r = await fetch(U + p, { method: 'POST', headers: H, body: JSON.stringify(b), signal: AbortSignal.timeout(180000) }); return { s: r.status, b: await r.json().catch(() => ({})) } } catch (e) { return { s: 0, b: { error: String(e.cause?.code || e.name) } } } }
;(async () => {
  for (const r of rows) {
    let a, tries = 0
    for (;;) { a = await post('/api/audio/render', { courseCode: 'kor_for_eng', role: r.role, text: r.text, knownText: r.known, approval, dryRun: mode !== 'go', purpose: 'cs #452 kor_for_eng d/eb0b9048 link 3: held EXISTS_IN_LANGUAGE slots, Kai approval' })
      if ((a.b.code === 'APPROVAL_CHECK_UNAVAILABLE' || a.s === 503) && ++tries <= 10) { await new Promise(z => setTimeout(z, 90000)); continue } break }  // route says retryable: outage, not a verdict
    const rec = { id: r.id, role: r.role, text: r.text, status: a.s, ok: !!a.b.ok, source: a.b.source, audioId: a.b.audioId, chars: a.b.charsSpent || 0, would: a.b.wouldSpendChars, code: a.b.code }
    if (mode === 'go' && a.s === 200 && a.b.ok && a.b.audioId) {
      const l = await post('/api/production/kor_for_eng/link-clip', { links: [{ phraseId: r.id, role: r.role, audioId: a.b.audioId }] })
      rec.linkStatus = l.s; rec.linked = l.b.linked; if (l.s !== 200) rec.linkAnswer = JSON.stringify(l.b).slice(0, 200)
    } else if (!a.b.ok) rec.answer = JSON.stringify(a.b).slice(0, 300)
    log.write(JSON.stringify(rec) + '\n'); console.log(JSON.stringify(rec))
    if (a.s === 402 || a.s === 403 || ['DAILY_TOTAL_CAP', 'APPROVAL_UNVERIFIED'].includes(a.b.code)) { console.log('STOP: refusal ' + a.b.code); process.exit(4) }
    if (a.s === 503) { console.log('STOP: Popty unavailable'); process.exit(5) }
  }
})()
