// cs #848: re-record the EXISTS-held target2 texts with Kai's signed approval (approval-origin.cjs). One call each, no retry;
// any refusal other than success stops and is logged with its code. Token from env CS_CONV_TOKEN, never argv.
const fs = require('fs'), path = require('path')
const logs = process.argv.slice(2).length ? process.argv.slice(2) : ['run2.txt', 'run3.txt']
const lines = logs.flatMap(f => fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').filter(l => l.startsWith('{')).map(JSON.parse))
const doneFile = path.join(__dirname, 'held-run.txt')
const already = fs.existsSync(doneFile) ? new Set(fs.readFileSync(doneFile, 'utf8').split('\n').filter(l => l.startsWith('{')).map(JSON.parse).filter(x => x.audioId).map(x => x.text)) : new Set()
const texts = [...new Set(lines.filter(x => x.held).map(x => x.text))].filter(t => !already.has(t))
const limit = Number(process.env.LIMIT || texts.length)
;(async () => {
  let n = 0, chars = 0
  for (const text of texts.slice(0, limit)) {
    const r = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'kai-848at', 'x-cs-conv': process.env.CS_CONV_TOKEN },
      body: JSON.stringify({ courseCode: 'ita_for_eng', role: 'target2', text, approval: 'kai:2026-12-15:en-it stage samples fix (Kai approved, Nimesh stage refusal)', purpose: 'KAI GO cs #848: re-record held target2 for en-it stage samples check' }) })
    const j = await r.json().catch(() => ({ ok: false, error: 'non-json ' + r.status }))
    const out = JSON.stringify({ text, status: r.status, source: j.source, audioId: j.audioId, chars: j.charsSpent, event: j.editEventId, code: j.code, error: j.error && String(j.error).slice(0, 300) })
    console.log(out); fs.appendFileSync(doneFile, out + '\n')
    if (!j.ok) { console.log(`STOP ${j.code}`); break }
    n++; chars += j.charsSpent || 0
  }
  console.log(`DONE ${n}/${Math.min(limit, texts.length)} chars=${chars}`)
})()
