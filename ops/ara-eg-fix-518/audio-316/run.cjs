// cs #316: one ask per slot via POST /api/audio/render (library first), then fill the phrase slot via Popty link-clip. No DB access.
const fs = require('fs'); const dir = __dirname
const asks = require(dir + '/asks.json'); const out = process.argv[2]
const P = 'http://localhost:3470', H = { 'Content-Type': 'application/json', 'x-agent-id': 'cs-ara-eg-fix-518' }
const VOICE = { known: 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', target1: 'azure_ar-EG-SalmaNeural', target2: 'azure_ar-EG-ShakirNeural' }
const STOP = /DAILY_TOTAL_CAP|NOT_IN_CHAIN|REPEAT|STOP|TRIP|RATE/
async function post(path, body) {
  try { const r = await fetch(P + path, { method: 'POST', headers: H, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) }); return { status: r.status, body: await r.json().catch(() => ({})) } }
  catch (e) { return { status: 0, body: { ok: false, error: String(e.cause && e.cause.code || e.name) } } }
}
;(async () => {
  const dry = process.argv[3] === 'dry'
  for (const a of asks) {
    const body = { courseCode: 'ara_eg_for_eng', role: a.role, text: a.text, purpose: 'ara_eg fix plan d/39e905a4 re-say', voiceId: VOICE[a.role], ...(a.role !== 'known' ? { knownText: a.known } : {}), ...(dry ? { dryRun: true } : {}) }
    const r = await post('/api/audio/render', body)
    const rec = { role: a.role, text: a.text, slots: a.slots, status: r.status, ok: !!r.body.ok, source: r.body.source, audioId: r.body.audioId, voiceId: r.body.voiceId, charsSpent: r.body.charsSpent || 0, wouldSpendChars: r.body.wouldSpendChars, code: r.body.code, error: r.body.error }
    if (!dry && r.body.ok && r.body.audioId) {
      const l = await post('/api/production/ara_eg_for_eng/link-clip', { links: a.slots.map(phraseId => ({ phraseId, role: a.role, audioId: r.body.audioId })) })
      rec.link = { status: l.status, linked: l.body.linked, results: (l.body.results || []).map(x => ({ slot: x.slot, ok: x.ok, code: x.code, error: x.error })) }
      if (!l.body.results) rec.link.body = JSON.stringify(l.body).slice(0, 400)
    }
    fs.appendFileSync(out, JSON.stringify(rec) + '\n')
    if (r.status === 402 || STOP.test(String(r.body.code || ''))) { fs.appendFileSync(out, JSON.stringify({ stopped: true, code: r.body.code, status: r.status }) + '\n'); break }
  }
})()
