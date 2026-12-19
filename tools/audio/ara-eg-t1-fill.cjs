#!/usr/bin/env node
'use strict'
/**
 * ara-eg-t1-fill.cjs — cs #633 (copy of deu-at-t2-clone-fill, cs #477 (Kai GO 2026-12-14 11:25Z: "Keep the human clips of course, generate the rest").
 *
 * ara_eg_for_eng target1: Azure Salma -> ElevenLabs 7tYlydnhbYm2mbNNKJYT on eleven_v4_turbo (Kai 2026-12-15 11:15Z: "Just pick one of
 * the targets and run that on turbo"). `slots` builds the slot list from Popty's /seeds + /script-view (components skipped,
 * as the Austrian list did). Original header follows.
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

const COURSE = 'ara_eg_for_eng'
const CLONE = 'elevenlabs_7tYlydnhbYm2mbNNKJYT'
const ROLE = 'target1'
const AGENT = 'kai-633'
const PURPOSE = 'Kai GO 2026-12-15 11:15Z (cs #633): ara_eg target1 re-voiced on ElevenLabs 7tYlydnhbYm2mbNNKJYT, v4 Turbo'
// The re-record grant (EXISTS_IN_LANGUAGE door): a kai: token sent from Kai's seat (x-cs-conv from CS_CONV_TOKEN, never argv).
// Only ever on render; link-clip never carries an approval, so the human-take lock stays on.
const APPROVAL = 'kai:2026-12-15:Kai GO 11:15Z re-voice ara_eg target1 on ElevenLabs turbo (cs #633)'
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
const DIR = process.env.FILL_DIR || path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/tools/audio/ara-eg-t1-fill')
const SLOTS = process.env.SLOTS_FILE || path.join(__dirname, '../../ops/ara-eg-t1-fill/slots-2026-12-15.json')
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
    try { const h = await http('GET', '/health'); if (h.json && h.json.dbLoadGate && h.json.dbLoadGate.level !== 'red') return } catch {}   // cs #924: amber is paced by Popty's own governor; only red holds
    if (i % 10 === 0) console.log('[gate] red, waiting')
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
  // --held (cs #799): read only the clips the link pass holds as current-clip-voice-unknown.
  const heldOnly = process.argv.includes('--held') ? new Set(linksFromFill(slots, readJsonl(F.render)).unknown) : null
  for (const s of slots) if (s[3] && !done.has(s[3]) && !one.has(s[3]) && (!heldOnly || heldOnly.has(s[3]))) one.set(s[3], s)
  const todo = [...one.values()]
  console.log(`census: ${todo.length} clip ids to read (${done.size} done)`)
  const par = Number(arg('--parallel', 1))   // 3 at once stalled Popty past 300 s (14 Dec); one batch ≈ 45 s
  const one200 = async (i) => {
    const batch = todo.slice(i, i + 200)
    const r = await http('POST', `/api/production/${COURSE}/link-clip`, { dryRun: true, links: batch.map((s) => ({ ...slotField(s), role: ROLE, audioId: s[3] })) })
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

/**
 * fill (replaces census+plan+render; Kai 14 Dec 13:59Z: "target 2 and not human" is all we need to know). Per distinct
 * text, ONE render call WITHOUT approval: words already recorded in deu come back EXISTS_IN_LANGUAGE with `existing`
 * [{audioId, voiceId, courseCode, side}] — no spend, and it names every clip of those words with its voice. Then:
 *   Sascha has the words (voice human_sasha_wanasky_deu_at) → donor = his take, nothing rendered;
 *   the clone already has them                              → donor = that clip;
 *   otherwise                                               → the same call WITH Kai's approval renders the clone.
 * New words (no clip anywhere) render on the first call. → render.jsonl {text, audioId, source, charsSpent, existing}
 */
const SASCHA = 'human_sasha_wanasky_deu_at'
/** One render call; a deploy drain (503 POPTY_RESTARTING: "nothing was rendered, applied or spent: send this same call again")
 * or a dropped socket is waited out and the SAME call re-sent, at most 15 times. Every other answer is final. */
async function renderCall(b) {
  for (let i = 0; ; i++) {
    let r = null, e = null
    try { r = await http('POST', '/api/audio/render', b) } catch (err) { e = err }
    // every 503 from this route says nothing was rendered (POPTY_RESTARTING, APPROVAL_CHECK_UNAVAILABLE …); 402/4xx stay final
    // cs-1 (Kai 14 Dec): 429 (provider concurrency), 502/503/504 and dropped sockets are transient — waited out, never fatal.
    // 402 and every other 4xx (spend refusals) stay final.
    const transient = r && [429, 502, 503, 504].includes(r.status)
    // cs #313 (Kai brief: no retries, no rerouting): every render answer is final unless RETRY_TRANSIENT=1 is set.
    if (!process.env.RETRY_TRANSIENT || !(e || transient) || i >= 180) { if (e) throw e; return r }
    console.log(`[popty] ${e ? 'network: ' + e.message : r.status + ' ' + ((r.json && r.json.code) || '')} — waiting, then the same call again (${i + 1})`)
    await new Promise((res) => setTimeout(res, Math.min(120000, 15000 * (i + 1))))
  }
}
async function render() {
  const slots = JSON.parse(fs.readFileSync(SLOTS, 'utf8'))
  const texts = [...new Set(slots.map((s) => s[2]))]
  const seen = new Set(readJsonl(F.render).map((r) => r.text))
  const maxChars = Number(arg('--max-chars', 363000)), limit = Number(arg('--limit', Infinity)), gap = Number(arg('--gap-ms', 300))
  let spent = readJsonl(F.render).reduce((a, r) => a + (r.charsSpent || 0), 0)
  const todo = texts.filter((t) => !seen.has(t)).slice(0, limit)
  console.log(`fill: ${todo.length} texts to decide (${seen.size} done), spent so far ${spent}, cap ${maxChars}`)
  let stop = null, n = 0
  const body = (text, approval) => ({ courseCode: COURSE, role: ROLE, text, voiceId: CLONE, voiceBound: true, purpose: PURPOSE, ...(approval ? { approval: APPROVAL } : {}) })
  // Per-text timing (Kai 14 Dec): gate wait, call 1 (no approval: library lookup), call 2 (approval: spend guard + provider + write-back).
  const TIM = path.join(DIR, 'timing.jsonl')
  const one = async (text, gateMs) => {
    let t0 = Date.now(), c1 = null, c2 = null
    const timed = async (b) => { const a = Date.now(); try { return await renderCall(b) } finally { const d = Date.now() - a; if (c1 === null) c1 = d; else c2 = d } }
    const done = () => append(TIM, { text, chars: [...text].length, gateMs, call1Ms: c1, call2Ms: c2, totalMs: Date.now() - t0 + gateMs })
    try { await oneInner(text, timed) } finally { done() }
  }
  const oneInner = async (text, renderCall) => {
    let r
    try { r = await renderCall(body(text, false)) } catch (err) { stop = `network: ${err.message}`; return }
    let j = r.json || {}, existing = null
    if (!j.ok && j.code === 'EXISTS_IN_LANGUAGE' && Array.isArray(j.existing)) {
      existing = j.existing
      const sascha = existing.find((x) => x.voiceId === SASCHA)
      const clone = existing.find((x) => x.voiceId === CLONE)
      if (sascha || clone) { append(F.render, { text, audioId: (sascha || clone).audioId, source: sascha ? 'donor-human' : 'donor-clone', charsSpent: 0, existing }); n++; return }
      if (spent + [...text].length > maxChars) { stop = `max-chars ${maxChars} reached (spent ${spent})`; return }
      try { r = await renderCall(body(text, true)) } catch (err) { stop = `network: ${err.message}`; return }
      j = r.json || {}
    }
    // cs #633: Popty's gender prep failing (its model call broke) holds only this text; it stays unrendered and a rerun picks it up.
    if (j.code === 'GENDER_PREP_MISSING') { append(F.render + '.held', { text, status: r.status, code: j.code, error: String(j.error || '').slice(0, 300) }); return }
    if (r.status < 200 || r.status > 299 || !j.ok) { stop = `${r.status} ${j.code || ''} ${String(j.error || '').slice(0, 300)} on "${text}"`; append(F.render + '.refused', { text, status: r.status, code: j.code, error: j.error }); return }
    spent += j.charsSpent || 0; n++
    append(F.render, { text, audioId: j.audioId, source: j.source, charsSpent: j.charsSpent || 0, voiceId: j.voiceId, model: j.model || j.modelId || null, existing })
    if (n % 200 === 0) console.log(`fill ${n}/${todo.length}, ${spent} chars`)
    if (gap) await new Promise((res) => setTimeout(res, gap))
  }
  // --parallel N, and --parallel-after "2026-12-14T19:00:00Z=8": worker k only runs while k < the limit of the moment.
  const par = Number(arg('--parallel', 3))
  const [afterAt, afterPar] = (arg('--parallel-after', '') || '').split('=')
  const limitNow = () => (afterAt && Date.now() >= Date.parse(afterAt) ? Number(afterPar) : par)
  const maxPar = Math.max(par, afterAt ? Number(afterPar) : 0)
  let next = 0
  const worker = async (k) => {
    while (!stop && next < todo.length) {
      if (k >= limitNow()) { await new Promise((res) => setTimeout(res, 30000)); continue }
      const g = Date.now(); await waitGreen()   // the gate before EVERY send: one cheap GET /health; red holds only this slot
      if (stop || next >= todo.length) break
      await one(todo[next++], Date.now() - g)
    }
  }
  await Promise.all([...Array(maxPar).keys()].map(worker))
  console.log(stop ? `STOPPED: ${stop}` : 'fill finished', `| ${n} texts this run, ${spent} chars total`)
  if (stop) process.exitCode = 2
}

/** Links from the fill log: a slot is replaced only when its current clip is KNOWN not human — named non-human in the
 * text's `existing` list. A slot whose clip is human, or unnamed (no `existing` read for it), is held and counted. */
function linksFromFill(slots, fillRows) {
  const byText = new Map(fillRows.filter((r) => r.audioId).map((r) => [r.text, r]))
  const links = [], held = {}, unknown = []
  const cen = new Map(readJsonl(F.census).filter((r) => r.voiceId).map((r) => [r.audioId, r]))   // cs #799: census names clips `existing` missed
  const hold = (why) => { held[why] = (held[why] || 0) + 1 }
  for (const s of slots) {
    const f = byText.get(s[2])
    if (!f) { hold('text-not-filled-yet'); continue }
    if (s[3] === f.audioId) continue
    if (!s[3]) { links.push({ s, l: { ...slotField(s), role: ROLE, audioId: f.audioId } }); continue }
    const cur = (f.existing || []).find((x) => x.audioId === s[3]) || cen.get(s[3])
    if (!cur) { hold('current-clip-voice-unknown'); unknown.push(s[3]); continue }
    if (isHuman(cur.voiceId)) { hold('human'); continue }
    if (cur.voiceId === CLONE) { hold('already-clone'); continue }
    links.push({ s, l: { ...slotField(s), role: ROLE, audioId: f.audioId, replace: true, expectCurrent: s[3] } })
  }
  return { links, held, unknown }
}

async function link() {
  const dry = process.argv.includes('--dry')
  const slots = JSON.parse(fs.readFileSync(SLOTS, 'utf8'))
  const linkedKeys = new Set(readJsonl(F.link).filter((r) => r.ok).map((r) => r.key))
  const { links: all, held } = linksFromFill(slots, readJsonl(F.render))
  const links = all.filter((x) => !linkedKeys.has(slotKey(x.s))).slice(0, Number(arg('--limit', Infinity)))
  const B = Number(arg('--batch', 500))
  console.log(`link: ${links.length} slots${dry ? ' (dry)' : ''}; held ${JSON.stringify(held)}`)
  const codes = {}
  for (let i = 0; i < links.length; i += B) {
    await waitGreen()
    const b = links.slice(i, i + B), t0 = Date.now()
    let r
    for (let t = 0; ; t++) {
      try { r = await http('POST', `/api/production/${COURSE}/link-clip`, { dryRun: dry, links: b.map((x) => x.l) }) } catch (e) { r = { status: 0, json: null, err: e.message } }
      if ((r.status === 0 || [429, 502, 503, 504].includes(r.status)) && t < 180) { console.log(`[link] transient ${r.status} ${r.err || ''} — waiting`); await new Promise((res) => setTimeout(res, 60000)); await waitGreen(); continue }
      break
    }
    if (!r.json || !Array.isArray(r.json.results)) throw new Error(`link batch ${i}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`)
    r.json.results.forEach((x, k) => {
      const c = x.ok ? (x.changed ? 'changed' : 'same') : x.code
      codes[c] = (codes[c] || 0) + 1
      if (!dry) append(F.link, { key: slotKey(b[k].s), slot: x.slot, before: x.before ?? b[k].s[3], after: b[k].l.audioId, ok: !!x.ok, changed: !!x.changed, code: x.code || null, error: x.error || null, eventId: r.json.eventId || null })
    })
    console.log(`link ${i + b.length}/${links.length} ${Date.now() - t0}ms event ${r.json.eventId || '-'} ${JSON.stringify(codes)}`)
  }
}

function status() {
  const ren = readJsonl(F.render), lk = readJsonl(F.link)
  const src = {}; for (const r of ren) src[r.source] = (src[r.source] || 0) + 1
  console.log(JSON.stringify({ census: readJsonl(F.census).length, rendered: ren.length, sources: src, chars: ren.reduce((a, r) => a + (r.charsSpent || 0), 0), linkedOk: lk.filter((r) => r.ok && r.changed).length, linkRefused: lk.filter((r) => !r.ok).length, events: [...new Set(lk.map((r) => r.eventId).filter(Boolean))] }, null, 1))
}

/** slots: [kind, id, target text, current target1 clip] from GET /seeds and /script-view (50 seeds a call, gate first). */
async function buildSlots() {
  const out = []
  const seeds = (await http('GET', `/api/production/${COURSE}/seeds`)).json.seeds
  for (const s of seeds) out.push(['seed', s.seed_number, s.target_text, s.target1_audio_id || null])
  const max = Math.max(...seeds.map((s) => s.seed_number))
  const legoSeen = new Set(), phSeen = new Set()
  for (let a = 1; a <= max; a += 50) {
    await waitGreen()
    const r = await http('GET', `/api/production/${COURSE}/script-view?seedStart=${a}&seedEnd=${Math.min(a + 49, max)}`)
    if (!r.json || !r.json.seeds) throw new Error(`script-view ${a}: ${r.status}`)
    for (const sd of r.json.seeds) for (const l of sd.legos || []) for (const p of l.phrases || []) {
      if (p.type === 'component') continue
      if (p.type === 'lego_debut') { if (!legoSeen.has(l.lego_id)) { legoSeen.add(l.lego_id); out.push(['lego', l.lego_id, p.target_text, p.target1_audio_uuid || null]) } continue }
      if (phSeen.has(p.id)) continue
      phSeen.add(p.id); out.push(['phrase', p.id, p.target_text, p.target1_audio_uuid || null])
    }
    console.log(`slots: seeds ${a}-${a + 49}, ${out.length} so far`)
  }
  fs.writeFileSync(SLOTS, JSON.stringify(out))
  console.log(`slots: ${out.length} written to ${SLOTS}`)
}

module.exports = { buildPlan, linksFromFill }
if (require.main === module) {
  const cmd = process.argv[2]
  const fn = { slots: buildSlots, census, plan, render, fill: render, link, status }[cmd]
  if (!fn) { console.error('usage: deu-at-t2-clone-fill.cjs census|plan|render|link|status'); process.exit(64) }
  Promise.resolve(fn()).catch((e) => { console.error(e); process.exit(1) })
}
