// cs #848 (Kai GO): render the en-it v6.0.0 missing target2 clips via the ONE render route. Sequential; stops at first refusal; no retry.
const fs = require('fs'), path = require('path')
const texts = JSON.parse(fs.readFileSync(path.join(__dirname, 'texts.json')))
;(async () => {
  let spent = 0, n = 0
  for (const text of texts.slice(1)) {
    const r = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'kai-848at' },
      body: JSON.stringify({ courseCode: 'ita_for_eng', role: 'target2', text, purpose: 'KAI GO cs #848: fill target2 missing from en-it v6.0.0 export (stage samples check)' }) })
    const j = await r.json().catch(() => ({ ok: false, error: 'non-json ' + r.status }))
    console.log(JSON.stringify({ text, status: r.status, source: j.source, audioId: j.audioId, chars: j.charsSpent, event: j.editEventId, code: j.code, error: j.error }))
    if (!j.ok) { console.log(`STOP refusal after ${n}: ${j.code || j.error}`); break }
    spent += j.charsSpent || 0; n++
  }
  console.log(`DONE rendered=${n} chars=${spent}`)
})()
