#!/usr/bin/env node
'use strict'
/**
 * deu-at-t2-clone-fill.cjs — cs #477 (Kai GO 2026-12-14 11:25Z: "Keep the human clips of course, generate the rest").
 *
 * Re-voices every target2 slot of deu_at_for_eng (seeds, LEGOs, non-component basket phrases) with Sascha's ElevenLabs
 * clone (elevenlabs_LdBQdW1Js3e0AfHdfPRf), keeping every human take. Popty HTTP only — no DB login needed:
 *
 *   census  WHO SPEAKS EACH CLIP: one dry-run link-clip per distinct clip id, linking a slot to the clip it already holds.
 *           link-clip reads the clip's voice_id before its changed:false shortcut and echoes it, so a dry run reveals the
 *           voice with no write. → census.jsonl {audioId, voiceId, code}
 *   plan    per text: a slot holding a human take or a clone clip is LEFT ALONE. Every other slot of the text gets a
 *           donor: Sascha's own take of the same words when one exists anywhere in the course (no spend), else a clone
 *           clip already rendered, else a render. → plan.json
 *   render  POST /api/audio/render {voiceId clone, voiceBound} per text that has no donor (library first in the route).
 *           STOPS on the first non-2xx (the refusal is the answer) and past --max-chars. → render.jsonl
 *   link    POST /api/production/deu_at_for_eng/link-clip, replace:true + expectCurrent, ≤500 a request, never an approval
 *           (the human-take trigger and checkPointer still guard every human clip). → link.jsonl = the rollback file:
 *           each line holds slot, before (the clip to restore) and after.
 * Every batch first reads GET /health and waits while dbLoadGate.level is not green.
 *
 *   node tools/audio/deu-at-t2-clone-fill.cjs census|plan|render [--max-chars N] [--parallel 3] [--limit N]|link [--dry]|status
 * Files: ~/ssi-evidence/ssi-dashboard-v7/tools/audio/deu-at-t2-clone-fill/
 */
const fs = require('fs')
const path = require('path')
const os = require('os')

const COURSE = 'deu_at_for_eng'
const CLONE = 'elevenlabs_LdBQdW1Js3e0AfHdfPRf'
const AGENT = 'kai-deu-at-t2'
const PURPOSE = "Kai GO 2026-12-14 11:25Z (cs #477): Sascha's clone voices deu_at target2 where he has no human take"
// The re-record grant (EXISTS_IN_LANGUAGE door): a kai: token sent from Kai's seat (x-cs-conv from CS_CONV_TOKEN, never argv).
// Only ever on render; link-clip never carries an approval, so the human-take lock stays on.
const APPROVAL = 'kai:2026-12-14:Kai GO 11:25Z re-voice deu_at target2 with Sascha clone, keep human takes (cs #477)'
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
const DIR = process.env.FILL_DIR || path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/tools/audio/deu-at-t2-clone-fill')
const SLOTS = process.env.SLOTS_FILE || path.join(__dirname, '../../ops/deu-at-t2-clone-fill/slots-2026-12-14.json')
const F = { census: path.join(DIR, 'census.jsonl'), plan: path.join(DIR, 'plan.json'), render: path.join(DIR, 'render.jsonl'), link: path.join(DIR, 'link.jsonl') }

const isHuman = (v) => typeof v === 'string' && v.startsWith('human_')
const slotKey = ([kind, id]) => `${kind}:${id}`
const slotField = ([kind, id]) => (kind === 'seed' ? { seedNumber: id } : kind === 'lego' ? { legoId: id } : { phraseId: id })
const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const append = (f, o) => fs.appendFileSync(f, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n')
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d }

async function http(method, p, body) {
  const r = await fetch(POPTY + p, { method, headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, ...(body && body.approval && process.env.CS_CONV_TOKEN ? { 'x-cs-conv': process.env.CS_CONV_TOKEN } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(600000) })
  let j; try { j = await r.json() } catch { j = null }
  return { status: r.status, json: j }
}
async function waitGreen() {
  for (let i = 0; ; i++) {
    try { const h = await http('GET', '/health'); if (h.json && h.json.dbLoadGate && h.json.dbLoadGate.level === 'green') return } catch {}
    if (i % 10 === 0) console.log('[gate] not green, waiting')
    await new Promise((r) => setTimeout(r, 30000))
  }
}

/** Pure: the plan from slots + voices (exported for a test). */
function buildPlan(slots, voiceOf, renderedByText = new Map()) {
  const byText = new Map()
  for (const s of slots) { const t = s[2]; if (!byText.has(t)) byText.set(t, []); byText.get(t).push(s) }
  const entries = []
  const tally = { keepHuman: 0, keepClone: 0, toLink: 0, texts: 0, renderTexts: 0, renderChars: 0, unknownVoice: 0 }
  for (const [text, ss] of byText) {
    const human = ss.find((s) => s[3] && isHuman(voiceOf.get(s[3])))
    const clone = ss.find((s) => s[3] && voiceOf.get(s[3]) === CLONE)
    const todo = []
    for (const s of ss) {
      const v = s[3] ? voiceOf.get(s[3]) : null
      if (s[3] && v === undefined) { tally.unknownVoice++; continue }
      if (isHuman(v)) { tally.keepHuman++; continue }
      if (v === CLONE) { tally.keepClone++; continue }
      todo.push(s)
    }
    if (!todo.length) continue
    const donor = human ? { audioId: human[3], from: 'human' } : clone ? { audioId: clone[3], from: 'clone' } : renderedByText.get(text) ? { audioId: renderedByText.get(text), from: 'rendered' } : null
    tally.texts++; tally.toLink += todo.length
    if (!donor) { tally.renderTexts++; tally.renderChars += [...text].length }
    entries.push({ text, donor, slots: todo })
  }
  return { entries, tally }
}

async function census() {
  fs.mkdirSync(DIR, { recursive: true })
  const slots = JSON.parse(fs.readFileSync(SLOTS, 'utf8'))
  const done = new Set(readJsonl(F.census).map((r) => r.audioId))
  const one = new Map()
  for (const s of slots) if (s[3] && !done.has(s[3]) && !one.has(s[3])) one.set(s[3], s)
  const todo = [...one.values()]
  console.log(`census: ${todo.length} clip ids to read (${done.size} done)`)
  const par = Number(arg('--parallel', 1))   // 3 at once stalled Popty past 300 s (14 Dec); one batch ≈ 45 s
  const one200 = async (i) => {
    const batch = todo.slice(i, i + 200)
    const r = await http('POST', `/api/production/${COURSE}/link-clip`, { dryRun: true, links: batch.map((s) => ({ ...slotField(s), role: 'target2', audioId: s[3] })) })
    if (!r.json || !Array.isArray(r.json.results)) throw new Error(`census batch ${i}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`)
    r.json.results.forEach((x, k) => append(F.census, { audioId: batch[k][3], voiceId: x.voiceId || null, code: x.code || null, slot: x.slot }))
  }
  for (let i = 0; i < todo.length; i += 200 * par) {
    await waitGreen()
    await Promise.all([...Array(par).keys()].map((k) => i + k * 200).filter((j) => j < todo.length).map(one200))
    console.log(`census ${Math.min(i + 200 * par, todo.length)}/${todo.length}`)
  }
}

function plan() {
  const slots = JSON.parse(fs.readFileSync(SLOTS, 'utf8'))
  const voiceOf = new Map(readJsonl(F.census).filter((r) => r.voiceId).map((r) => [r.audioId, r.voiceId]))
  const rendered = new Map(readJsonl(F.render).filter((r) => r.audioId).map((r) => [r.text, r.audioId]))
  const p = buildPlan(slots, voiceOf, rendered)
  const voices = {}; for (const v of voiceOf.values()) voices[v] = (voices[v] || 0) + 1
  fs.writeFileSync(F.plan, JSON.stringify({ at: new Date().toISOString(), voices, ...p }, null, 1))
  console.log(JSON.stringify({ voices, tally: p.tally }, null, 1))
}

async function render() {
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const seen = new Set(readJsonl(F.render).map((r) => r.text))
  const maxChars = Number(arg('--max-chars', 363000)), par = Number(arg('--parallel', 3)), limit = Number(arg('--limit', Infinity))
  let spent = readJsonl(F.render).reduce((a, r) => a + (r.charsSpent || 0), 0)
  const todo = p.entries.filter((e) => !e.donor && !seen.has(e.text)).slice(0, limit)
  console.log(`render: ${todo.length} texts, spent so far ${spent}, cap ${maxChars}`)
  let stop = null, n = 0
  for (let i = 0; i < todo.length && !stop; i += par) {
    if (i % 60 === 0) await waitGreen()
    await Promise.all(todo.slice(i, i + par).map(async (e) => {
      if (stop) return
      if (spent + [...e.text].length > maxChars) { stop = `max-chars ${maxChars} reached (spent ${spent})`; return }
      let r
      try { r = await http('POST', '/api/audio/render', { courseCode: COURSE, role: 'target2', text: e.text, voiceId: CLONE, voiceBound: true, purpose: PURPOSE, approval: APPROVAL }) } catch (err) { stop = `network: ${err.message}`; return }
      const j = r.json || {}
      if (r.status < 200 || r.status > 299 || !j.ok) { stop = `${r.status} ${j.code || ''} ${j.error || ''} on "${e.text}"`; append(F.render + '.refused', { text: e.text, status: r.status, code: j.code, error: j.error }); return }
      spent += j.charsSpent || 0; n++
      append(F.render, { text: e.text, audioId: j.audioId, source: j.source, charsSpent: j.charsSpent || 0, voiceId: j.voiceId, model: j.model || j.modelId || null })
    }))
    if (n && n % 150 < par) console.log(`render ${n} done, ${spent} chars`)
  }
  console.log(stop ? `STOPPED: ${stop}` : 'render finished', `| ${n} texts this run, ${spent} chars total`)
  if (stop) process.exitCode = 2
}

async function link() {
  const dry = process.argv.includes('--dry')
  const p = JSON.parse(fs.readFileSync(F.plan, 'utf8'))
  const rendered = new Map(readJsonl(F.render).filter((r) => r.audioId).map((r) => [r.text, r.audioId]))
  const linked = new Set(readJsonl(F.link).filter((r) => r.ok).map((r) => r.key))
  const links = []
  for (const e of p.entries) {
    const audioId = e.donor ? e.donor.audioId : rendered.get(e.text)
    if (!audioId) continue
    for (const s of e.slots) if (!linked.has(slotKey(s)) && s[3] !== audioId) links.push({ s, l: { ...slotField(s), role: 'target2', audioId, ...(s[3] ? { replace: true, expectCurrent: s[3] } : {}) } })
  }
  console.log(`link: ${links.length} slots${dry ? ' (dry)' : ''}`)
  const codes = {}
  for (let i = 0; i < links.length; i += 500) {
    await waitGreen()
    const b = links.slice(i, i + 500)
    const r = await http('POST', `/api/production/${COURSE}/link-clip`, { dryRun: dry, links: b.map((x) => x.l) })
    if (!r.json || !Array.isArray(r.json.results)) throw new Error(`link batch ${i}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`)
    r.json.results.forEach((x, k) => {
      codes[x.ok ? (x.changed ? 'changed' : 'same') : x.code] = (codes[x.ok ? (x.changed ? 'changed' : 'same') : x.code] || 0) + 1
      if (!dry) append(F.link, { key: slotKey(b[k].s), slot: x.slot, before: x.before ?? b[k].s[3], after: b[k].l.audioId, ok: !!x.ok, changed: !!x.changed, code: x.code || null, error: x.error || null, eventId: r.json.eventId || null })
    })
    console.log(`link ${i + b.length}/${links.length} event ${r.json.eventId || '-'} ${JSON.stringify(codes)}`)
  }
}

function status() {
  const ren = readJsonl(F.render), lk = readJsonl(F.link)
  const src = {}; for (const r of ren) src[r.source] = (src[r.source] || 0) + 1
  console.log(JSON.stringify({ census: readJsonl(F.census).length, rendered: ren.length, sources: src, chars: ren.reduce((a, r) => a + (r.charsSpent || 0), 0), linkedOk: lk.filter((r) => r.ok && r.changed).length, linkRefused: lk.filter((r) => !r.ok).length, events: [...new Set(lk.map((r) => r.eventId).filter(Boolean))] }, null, 1))
}

module.exports = { buildPlan }
if (require.main === module) {
  const cmd = process.argv[2]
  const fn = { census, plan, render, link, status }[cmd]
  if (!fn) { console.error('usage: deu-at-t2-clone-fill.cjs census|plan|render|link|status'); process.exit(64) }
  Promise.resolve(fn()).catch((e) => { console.error(e); process.exit(1) })
}
