// cs #848 pass 3 (Kai yes 15 Dec: render the rest directly, no dry runs). Skips texts already rendered or held in runs 1-2.
// EXISTS_IN_LANGUAGE -> HELD (logged). Any other refusal -> stop. No retries.
const fs = require('fs'), path = require('path')
const prior = ['run.log', 'run2.txt'].flatMap(f => fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').filter(l => l.startsWith('{')).map(JSON.parse))
const skip = new Set(prior.filter(x => x.audioId || x.held).map(x => x.text))
const all = JSON.parse(fs.readFileSync(path.join(__dirname, 'texts.json'))); skip.add(all[0])
const texts = all.filter(t => !skip.has(t))
;(async () => {
  let spent = 0, rendered = 0, held = 0
  console.log(`START ${texts.length}`)
  for (const text of texts) {
    const r = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'kai-848at' },
      body: JSON.stringify({ courseCode: 'ita_for_eng', role: 'target2', text, purpose: 'KAI GO cs #848: fill target2 missing from en-it v6.0.0 export (stage samples check)' }) })
    const j = await r.json().catch(() => ({ ok: false, error: 'non-json ' + r.status }))
    if (!j.ok && j.code === 'EXISTS_IN_LANGUAGE') { held++; console.log(JSON.stringify({ text, held: true, error: j.error })); continue }
    console.log(JSON.stringify({ text, status: r.status, source: j.source, audioId: j.audioId, chars: j.charsSpent, event: j.editEventId, code: j.code, error: j.error }))
    if (!j.ok) { console.log(`STOP render refusal ${j.code}`); break }
    spent += j.charsSpent || 0; rendered++
  }
  console.log(`DONE total=${texts.length} rendered=${rendered} held=${held} chars=${spent}`)
})()
