#!/usr/bin/env node
'use strict'
/**
 * deu-at-phrase-fill.cjs — cs #499 (KAI GO 2026-12-14 13:57Z): fill deu_at_for_eng's EMPTY known and target1 slots.
 * known → the course's cast known voice (Tom-006, Cartesia); target1 → the cast target1 voice (Tamara, ElevenLabs
 * eleven_v4_turbo). target2 is NEVER touched here (cs #477 owns it). Popty HTTP only — no DB login:
 *
 *   census  GET /api/production/deu_at_for_eng/seeds?status=all → every EMPTY known/target1 slot of seeds, new LEGOs and
 *           non-component basket phrases, grouped by (role, text). → asks.json
 *   dry     POST /api/audio/render dryRun:true for the first --limit asks (the route allows ~100 dry runs/hour per caller).
 *   render  POST /api/audio/render {voiceId: cast voice} per ask, ONCE, stops on the first non-2xx (a refusal is the answer)
 *           and before a role passes its cap (--cartesia-cap 10000, --eleven-cap 5000 chars). → render.jsonl
 *   link    POST /api/production/deu_at_for_eng/link-clip FILL-ONLY (no replace) for every empty slot of each rendered text.
 *           → link.jsonl (fill-only: the undo is re-emptying those slots; no clip was displaced).
 * Every batch first waits for GET /health dbLoadGate.level green.
 * Files: ~/ssi-evidence/ssi-dashboard-v7/tools/audio/deu-at-phrase-fill/
 */
const fs = require('fs')
const path = require('path')
const os = require('os')

const COURSE = 'deu_at_for_eng'
const VOICE = { known: 'cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9', target1: 'elevenlabs_Zq8xdM7UEWBINjdZQdBE' }
const AGENT = process.env.FILL_AGENT || 'kai-523'
// Kai's ruling 2026-12-14 (cs #523): on EXISTS_IN_LANGUAGE, link an existing clip if it is already in the slot's voice,
// otherwise render it in the slot's voice under Kai's approval token (rerecord-gate tokenGrant; origin verified by the
// Kai-seat x-cs-conv header from CS_CONV_TOKEN). GENDER_PREP_MISSING and every other refusal still stop the run.
const APPROVAL = 'kai:2026-12-14:deu_at_for_eng slot voice differs from the existing eng clip (Kai ruling cs #523)'
const { sameVoice } = require('../../services/shared/resolve-voice.cjs')
const PURPOSE = 'KAI GO 2026-12-14 13:57Z (cs #499): fill empty deu_at known (Tom-006) and target1 (Tamara) slots'
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
const DIR = process.env.FILL_DIR || path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/tools/audio/deu-at-phrase-fill')
fs.mkdirSync(DIR, { recursive: true })
const F = { asks: path.join(DIR, 'asks.json'), dry: path.join(DIR, 'dry.jsonl'), render: path.join(DIR, 'render.jsonl'), link: path.join(DIR, 'link.jsonl') }
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d }
const append = (f, o) => fs.appendFileSync(f, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n')
const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])

async function http(method, p, body, extra = {}) {
  const r = await fetch(POPTY + p, { method, headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, ...extra }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(600000) })
  let j; try { j = await r.json() } catch { j = null }
  return { status: r.status, json: j }
}
async function waitGreen() {
  for (let i = 0; i < 240; i++) {
    try { const h = await http('GET', '/health'); if (h.json && h.json.dbLoadGate && h.json.dbLoadGate.level === 'green') return } catch {}
    if (i % 10 === 0) console.log('[gate] not green, waiting')
    await new Promise((r) => setTimeout(r, 30000))
  }
  throw new Error('load gate not green for 2h')
}

/** Pure: empty known/target1 slots of the seeds payload, grouped by (role, text). */
function buildAsks(seeds) {
  const m = new Map()
  const add = (kind, id, role, text, known) => {
    if (!text) return
    const k = `${role}\u0000${text}`
    if (!m.has(k)) m.set(k, { role, text, known, slots: [] })
    m.get(k).slots.push([kind, id])
  }
  for (const s of seeds) {
    for (const r of ['known', 'target1']) if (!s[`${r}_audio_id`]) add('seed', s.seed_number, r, r === 'known' ? s.known_text : s.target_text, s.known_text)
    for (const l of s.legos || []) {
      if (l.is_new) for (const r of ['known', 'target1']) if (!l[`${r}_audio_id`]) add('lego', l.lego_id, r, r === 'known' ? l.known_text : l.target_text, l.known_text)
      for (const p of l.basket_phrases || []) {
        if (p.phrase_role === 'component') continue
        for (const r of ['known', 'target1']) if (!p[`${r}_audio_id`]) add('phrase', p.id, r, r === 'known' ? p.known_text : p.target_text, p.known_text)
      }
    }
  }
  return [...m.values()]
}
const slotField = ([kind, id]) => (kind === 'seed' ? { seedNumber: id } : kind === 'lego' ? { legoId: id } : { phraseId: id })

async function main() {
  const cmd = process.argv[2]
  if (cmd === 'census') {
    const r = await http('GET', `/api/production/${COURSE}/seeds?status=all`)
    const asks = buildAsks(r.json.seeds)
    fs.writeFileSync(F.asks, JSON.stringify(asks, null, 1))
    const t = {}; for (const a of asks) { t[a.role] = t[a.role] || { texts: 0, slots: 0, chars: 0 }; t[a.role].texts++; t[a.role].slots += a.slots.length; t[a.role].chars += a.text.length }
    console.log(JSON.stringify(t))
    return
  }
  const asks = JSON.parse(fs.readFileSync(F.asks, 'utf8'))
  if (cmd === 'dry') {
    const lim = +arg('--limit', 40)
    const pick = [...asks.filter((a) => a.role === 'known').slice(0, lim / 2), ...asks.filter((a) => a.role === 'target1').slice(0, lim / 2)]
    await waitGreen()
    for (const a of pick) {
      const r = await http('POST', '/api/audio/render', { courseCode: COURSE, role: a.role, text: a.text, knownText: a.known, voiceId: VOICE[a.role], purpose: PURPOSE, dryRun: true })
      append(F.dry, { role: a.role, text: a.text, status: r.status, answer: r.json })
      console.log(a.role, r.status, r.json && (r.json.source || r.json.code), r.json && r.json.voiceId, JSON.stringify(a.text))
    }
    return
  }
  if (cmd === 'render') {
    const cap = { known: +arg('--cartesia-cap', 10000), target1: +arg('--eleven-cap', 5000) }
    const done = new Set(readJsonl(F.render).filter((x) => x.ok).map((x) => `${x.role}\u0000${x.text}`))
    const spent = { known: 0, target1: 0 }
    for (const x of readJsonl(F.render)) if (x.ok && x.source === 'rendered') spent[x.role] += x.chars || 0
    let n = 0
    for (const a of asks) {
      if (done.has(`${a.role}\u0000${a.text}`)) continue
      if (spent[a.role] + a.text.length > cap[a.role]) { console.log(`STOP: ${a.role} would pass cap ${cap[a.role]}`); break }
      if (n++ % 15 === 0) await waitGreen()
      const body = { courseCode: COURSE, role: a.role, text: a.text, knownText: a.known, voiceId: VOICE[a.role], purpose: PURPOSE }
      let r = await http('POST', '/api/audio/render', body)
      // POPTY_RESTARTING is "try later, nothing was rendered", not a refusal: wait and send the same ask (library-first, so safe).
      for (let w = 0; w < 10 && r.status === 503 && r.json && r.json.code === 'POPTY_RESTARTING'; w++) {
        await new Promise((res) => setTimeout(res, ((r.json.retryAfterS || 120) + 10) * 1000)); await waitGreen()
        r = await http('POST', '/api/audio/render', body)
      }
      if (r.status === 409 && r.json && r.json.code === 'EXISTS_IN_LANGUAGE') {
        const same = (r.json.existing || []).find((e) => sameVoice(e.voiceId, VOICE[a.role]))
        if (same) r = { status: 200, json: { ok: true, source: 'existing-same-voice', audioId: same.audioId, voiceId: same.voiceId } }
        else {
          if (!process.env.CS_CONV_TOKEN) { console.log('STOP: EXISTS_IN_LANGUAGE in another voice and no CS_CONV_TOKEN for the Kai approval'); append(F.render, { role: a.role, text: a.text, ok: false, status: 409, answer: r.json }); break }
          console.log(a.role, 'EXISTS_IN_LANGUAGE other voice -> render with Kai approval', JSON.stringify(a.text))
          r = await http('POST', '/api/audio/render', { ...body, approval: APPROVAL }, { 'x-cs-conv': process.env.CS_CONV_TOKEN })
        }
      }
      const ok = r.status >= 200 && r.status < 300 && r.json && r.json.ok
      const rec = { role: a.role, text: a.text, ok, status: r.status, source: r.json && r.json.source, audioId: r.json && r.json.audioId, voiceId: r.json && r.json.voiceId, chars: (r.json && r.json.charsSpent) || 0, answer: ok ? undefined : r.json }
      append(F.render, rec)
      if (ok && rec.source === 'rendered') spent[a.role] += rec.chars || a.text.length
      console.log(a.role, r.status, rec.source || (r.json && r.json.code), rec.audioId, JSON.stringify(a.text))
      if (!ok) { console.log('STOP: refusal is the answer', JSON.stringify(r.json).slice(0, 400)); break }
    }
    console.log('spent', JSON.stringify(spent))
    return
  }
  if (cmd === 'link') {
    const byKey = new Map(readJsonl(F.render).filter((x) => x.ok && x.audioId).map((x) => [`${x.role}\u0000${x.text}`, x]))
    const linked = new Set(readJsonl(F.link).filter((x) => x.ok).map((x) => `${x.role}\u0000${x.slot.join(':')}`))
    let batch = []
    const flush = async () => {
      if (!batch.length) return
      await waitGreen()
      const r = await http('POST', `/api/production/${COURSE}/link-clip`, { links: batch.map((b) => ({ ...slotField(b.slot), role: b.role, audioId: b.audioId })) })
      const res = (r.json && r.json.results) || []
      batch.forEach((b, i) => append(F.link, { ...b, ok: r.status === 200 && (!res[i] || res[i].ok !== false), status: r.status, result: res[i] }))
      console.log('link batch', batch.length, r.status, JSON.stringify(r.json).slice(0, 300))
      batch = []
    }
    for (const a of asks) {
      const x = byKey.get(`${a.role}\u0000${a.text}`); if (!x) continue
      for (const slot of a.slots) {
        if (linked.has(`${a.role}\u0000${slot.join(':')}`)) continue
        batch.push({ slot, role: a.role, audioId: x.audioId })
        if (batch.length >= +arg('--batch', 25)) await flush()
      }
    }
    await flush()
    return
  }
  console.log('usage: deu-at-phrase-fill.cjs census|dry [--limit N]|render [--cartesia-cap N] [--eleven-cap N]|link')
}
module.exports = { buildAsks }
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1) })
