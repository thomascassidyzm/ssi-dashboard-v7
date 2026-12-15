// cs #848 pass 2 (Kai GO): for each remaining text, dry-run first. would-render -> render once (Cartesia, the course's resolved
// target2 voice). EXISTS_IN_LANGUAGE -> HELD (logged, never re-routed). Any other refusal -> stop. No retries.
const fs = require('fs'), path = require('path')
const done = new Set(fs.readFileSync(path.join(__dirname, 'run.log'), 'utf8').split('\n').filter(l => l.includes('"audioId"')).map(l => JSON.parse(l).text))
done.add(JSON.parse(fs.readFileSync(path.join(__dirname, 'texts.json')))[0])
const texts = JSON.parse(fs.readFileSync(path.join(__dirname, 'texts.json'))).filter(t => !done.has(t))
const call = async (text, dryRun) => {
  const r = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'kai-848at' },
    body: JSON.stringify({ courseCode: 'ita_for_eng', role: 'target2', text, dryRun, purpose: 'KAI GO cs #848: fill target2 missing from en-it v6.0.0 export (stage samples check)' }) })
  return { status: r.status, j: await r.json().catch(() => ({ ok: false, error: 'non-json ' + r.status })) }
}
;(async () => {
  let spent = 0, rendered = 0, held = 0, linked = 0
  for (const text of texts) {
    const d = await call(text, true)
    if (!d.j.ok) {
      if (d.j.code === 'EXISTS_IN_LANGUAGE') { held++; console.log(JSON.stringify({ text, held: true, error: d.j.error })); continue }
      console.log(JSON.stringify({ text, status: d.status, code: d.j.code, error: d.j.error })); console.log('STOP dry-run refusal'); break
    }
    if (d.j.source === 'library') { linked++ }
    const r = await call(text, false)
    console.log(JSON.stringify({ text, status: r.status, source: r.j.source, audioId: r.j.audioId, chars: r.j.charsSpent, event: r.j.editEventId, code: r.j.code, error: r.j.error }))
    if (!r.j.ok) { if (r.j.code === 'EXISTS_IN_LANGUAGE') { held++; continue } console.log('STOP render refusal'); break }
    spent += r.j.charsSpent || 0; rendered++
  }
  console.log(`DONE total=${texts.length} rendered=${rendered} libraryLinked=${linked} held=${held} chars=${spent}`)
})()
