// cs #758 (link 2 of cs #751): audio for ara_eg pass 2. Extends ../../ara-eg-fix-518/audio-316/run.cjs with LEGO slots and
// presentation intros. Reads live rows ONLY through Popty GET /seeds; every clip comes from POST /api/audio/render (library
// first, one call, no retries, a refusal stops the run); slots are filled by POST link-clip (replace+expectCurrent where a
// clip is already linked; link-clip checks the text). Presentation renders name their LEGO, so render binds them itself.
// Usage: node run.cjs <out.jsonl> [dry]
const fs = require('fs'); const dir = __dirname
const meta = require(dir + '/cdeg-meta.json'); const intros = require(dir + '/intros.json')
const out = process.argv[2]; const dry = process.argv[3] === 'dry'
const C = 'ara_eg_for_eng', P = 'http://localhost:3470', H = { 'Content-Type': 'application/json', 'x-agent-id': 'kai-cs-758' }
const VOICE = { known: 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', target1: 'azure_ar-EG-SalmaNeural', target2: 'azure_ar-EG-ShakirNeural' }
const STOP = /DAILY_TOTAL_CAP|NOT_IN_CHAIN|REPEAT|STOP|TRIP|RATE/
const COL = { known: 'known_audio_id', target1: 'target1_audio_id', target2: 'target2_audio_id', presentation: 'presentation_audio_id' }
async function call(method, path, body) {
  try { const r = await fetch(P + path, { method, headers: H, body: body && JSON.stringify(body), signal: AbortSignal.timeout(180000) }); return { status: r.status, body: await r.json().catch(() => ({})) } }
  catch (e) { return { status: 0, body: { ok: false, error: String(e.cause && e.cause.code || e.name) } } }
}
;(async () => {
  const { body } = await call('GET', `/api/production/${C}/seeds`)
  const L = {}, PH = {}
  for (const s of body.seeds) for (const l of s.legos || []) { L[l.lego_id] = l; for (const p of l.basket_phrases || []) PH[p.id.replace(C + ':', '')] = p }
  const asks = new Map() // role|text -> {role,text,known,slots:[{kind,id,current}]}
  const add = (role, text, known, slot) => { const k = role + '|' + text; if (!asks.has(k)) asks.set(k, { role, text, known, slots: [] }); asks.get(k).slots.push(slot) }
  const phrase = (id, roles) => { const p = PH[id]; if (!p) return fs.appendFileSync(out, JSON.stringify({ missing: id }) + '\n'); for (const r of roles) add(r, r === 'known' ? p.known_text : p.target_text, p.known_text, { kind: 'phraseId', id: C + ':' + id, current: p[COL[r]] }) }
  meta.new_rows.forEach((id) => phrase(id, ['known', 'target1', 'target2']))
  meta.changed_known.forEach((id) => phrase(id, ['known']))
  meta.changed_target.forEach((id) => phrase(id, ['target1', 'target2']))
  for (const id of meta.legos) { const l = L[id]; for (const r of ['known', 'target1', 'target2']) add(r, r === 'known' ? l.known_text : l.target_text, l.known_text, { kind: 'legoId', id, current: l[COL[r]] }) }
  for (const [id, text] of Object.entries(intros)) if (id[0] === 'S') add('presentation', text, null, { kind: 'legoId', id, presentation: true })
  for (const a of asks.values()) {
    const pres = a.role === 'presentation'
    const req = { courseCode: C, role: a.role, text: a.text, purpose: 'ara_eg pass 2 (cs #751/#758, plan d/39e905a4)', ...(VOICE[a.role] ? { voiceId: VOICE[a.role] } : {}), ...(a.known && a.role !== 'known' ? { knownText: a.known } : {}), ...(pres ? { legoId: a.slots[0].id } : {}), ...(dry ? { dryRun: true } : {}) }
    const r = await call('POST', '/api/audio/render', req)
    const rec = { role: a.role, text: a.text, slots: a.slots.map((s) => s.id), status: r.status, ok: !!r.body.ok, source: r.body.source, audioId: r.body.audioId, voiceId: r.body.voiceId, provider: r.body.provider, charsSpent: r.body.charsSpent || 0, wouldSpendChars: r.body.wouldSpendChars, legoLinked: r.body.legoLinked, code: r.body.code, error: r.body.error }
    if (!dry && !pres && r.body.ok && r.body.audioId) {
      const links = a.slots.filter((s) => s.current !== r.body.audioId).map((s) => ({ [s.kind]: s.id, role: a.role, audioId: r.body.audioId, ...(s.current ? { replace: true, expectCurrent: s.current } : {}) }))
      if (links.length) { const l = await call('POST', `/api/production/${C}/link-clip`, { links }); rec.link = { status: l.status, linked: l.body.linked, results: (l.body.results || []).map((x) => ({ slot: x.slot, ok: x.ok, code: x.code, error: x.error })) }; if (!l.body.results) rec.link.body = JSON.stringify(l.body).slice(0, 400) }
      else rec.link = { already: true }
    }
    fs.appendFileSync(out, JSON.stringify(rec) + '\n')
    if (r.status === 402 || STOP.test(String(r.body.code || ''))) { fs.appendFileSync(out, JSON.stringify({ stopped: true, code: r.body.code, status: r.status }) + '\n'); break }
  }
})()
