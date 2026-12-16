#!/usr/bin/env node
'use strict'
/**
 * slk-voice-fill.cjs — cs #691 (Kai YES 2026-12-15 12:38Z: "Voice Slovak now, Slovak first over today and tomorrow, with the
 * English after it, library first? Y"). Voices a fresh course's seeds, new-LEGO debuts and non-component practice phrases on the
 * course CAST (target1, target2, then known), through Popty's one route only. Built from ara-eg-t1-fill.cjs (cs #633).
 *
 *   slots          [kind, id, role, text] from GET /seeds + /script-view (components skipped; a LEGO's slot is its debut phrase).
 *   fill  --role R one POST /api/audio/render per distinct text (voiceId = cast voice, voice-bound): library first (a cast-voice clip
 *                  comes back free). EXISTS_IN_LANGUAGE (the words exist in ANOTHER voice) is re-sent once with Kai's approval
 *                  token so the cast voice renders it. Any other refusal STOPS the run (the refusal is the answer; never retried).
 *                  The job's own cap: DAY_CAP chars per UTC day summed over this ledger; at the cap the phase ends with exit 4.
 *   link  --role R POST /api/production/<course>/link-clip, FILL-ONLY (empty slots; never replace), ≤500 a request; refusals are held.
 *   run            target1 → target2 → known, fill then link each; on exit 4 sleeps to 00:05Z next UTC day and resumes. Ends with
 *                  `status`. Every batch reads GET /health first and waits while dbLoadGate is not green.
 *   status         per day/role: chars, sources, linked, held codes.
 * Files: ~/ssi-evidence/ssi-dashboard-v7/tools/audio/slk-voice-fill/
 */
const fs = require('fs')
const path = require('path')
const os = require('os')

const COURSE = process.env.FILL_COURSE || 'slk_for_eng'
const AGENT = 'kai-691'
const PURPOSE = 'Kai YES 2026-12-15 12:38Z (cs #691): voice slk_for_eng on the cast, Slovak first, library first'
const APPROVAL = 'kai:2026-12-15:Kai YES 12:38Z voice slk_for_eng whole course on the cast voices (cs #691)'
const DAY_CAP = Number(process.env.DAY_CAP || 950000)
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
const DIR = process.env.FILL_DIR || path.join(os.homedir(), 'ssi-evidence/ssi-dashboard-v7/tools/audio/slk-voice-fill')
const F = { slots: path.join(DIR, 'slots.json'), render: path.join(DIR, 'render.jsonl'), refused: path.join(DIR, 'refused.jsonl'), link: path.join(DIR, 'link.jsonl') }
const ROLES = ['target1', 'target2', 'known']

const readJsonl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const append = (f, o) => fs.appendFileSync(f, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n')
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d }
const day = (iso) => String(iso).slice(0, 10)
const today = () => new Date().toISOString().slice(0, 10)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const slotField = (kind, id) => (kind === 'seed' ? { seedNumber: id } : kind === 'lego' ? { legoId: id } : { phraseId: id })

async function http(method, p, body) {
  const r = await fetch(POPTY + p, { method, headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT, ...(body && body.approval && process.env.CS_CONV_TOKEN ? { 'x-cs-conv': process.env.CS_CONV_TOKEN } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(600000) })
  let j; try { j = await r.json() } catch { j = null }
  return { status: r.status, json: j }
}
async function waitGreen() {
  for (let i = 0; ; i++) {
    try { const h = await http('GET', '/health'); if (h.json && h.json.dbLoadGate && h.json.dbLoadGate.level === 'green') return } catch {}
    if (i % 10 === 0) console.log('[gate] not green / Popty unreachable, waiting')
    await sleep(30000)
  }
}
/** Popty down or restarting (deploy) is waited out: network errors and 502/503/504 say nothing was rendered. Everything else is final. */
async function call(method, p, body) {
  for (let i = 0; ; i++) {
    let r = null
    try { r = await http(method, p, body) } catch (e) { r = { status: 0, json: null, err: e.message } }
    if ((r.status === 0 || [502, 503, 504].includes(r.status)) && i < 240) { console.log(`[popty] ${r.status} ${r.err || (r.json && r.json.code) || ''} — waiting`); await sleep(30000); await waitGreen(); continue }
    return r
  }
}

let castCache = null
async function cast(role) {
  if (!castCache) castCache = (await call('GET', `/api/courses/${COURSE}/voice-config/resolved`)).json.resolved.voices
  const v = castCache[role] && castCache[role].voiceId
  if (!v) throw new Error(`no cast voice for ${role}`)
  const prov = castCache[role].provider
  return prov && !String(v).includes('_') && !String(v).startsWith(prov) ? `${prov}_${v}` : v
}

async function buildSlots() {
  fs.mkdirSync(DIR, { recursive: true })
  const out = []
  const seeds = (await call('GET', `/api/production/${COURSE}/seeds`)).json.seeds
  for (const s of seeds) { out.push(['seed', s.seed_number, 'target', s.target_text, s.known_text]) }
  const max = Math.max(...seeds.map((s) => s.seed_number))
  const legoSeen = new Set(), phSeen = new Set()
  for (let a = 1; a <= max; a += 50) {
    await waitGreen()
    const r = await call('GET', `/api/production/${COURSE}/script-view?seedStart=${a}&seedEnd=${Math.min(a + 49, max)}`)
    if (!r.json || !r.json.seeds) throw new Error(`script-view ${a}: ${r.status}`)
    for (const sd of r.json.seeds) for (const l of sd.legos || []) for (const p of l.phrases || []) {
      if (p.type === 'component') continue
      if (p.type === 'lego_debut') { if (!legoSeen.has(l.lego_id)) { legoSeen.add(l.lego_id); out.push(['lego', l.lego_id, 'target', p.target_text, p.known_text]) } continue }
      if (phSeen.has(p.id)) continue
      phSeen.add(p.id); out.push(['phrase', p.id, 'target', p.target_text, p.known_text])
    }
  }
  // one row per (slot, role): [kind, id, role, text]
  const slots = []
  for (const [k, id, , t, kn] of out) { slots.push([k, id, 'target1', t]); slots.push([k, id, 'target2', t]); slots.push([k, id, 'known', kn]) }
  fs.writeFileSync(F.slots, JSON.stringify(slots))
  const chars = {}; for (const r of ROLES) { const ts = new Set(slots.filter((s) => s[2] === r).map((s) => s[3])); chars[r] = { slots: slots.filter((s) => s[2] === r).length, texts: ts.size, chars: [...ts].reduce((a, t) => a + [...t].length, 0) } }
  console.log(`slots: ${slots.length} written ${F.slots}`, JSON.stringify(chars))
}

function spentOn(d) { return readJsonl(F.render).filter((r) => day(r.at) === d).reduce((a, r) => a + (r.charsSpent || 0), 0) }

async function fill(role) {
  const voiceId = await cast(role)
  const slots = JSON.parse(fs.readFileSync(F.slots, 'utf8')).filter((s) => s[2] === role)
  const texts = [...new Set(slots.map((s) => s[3]).filter(Boolean))]
  const seen = new Set(readJsonl(F.render).filter((r) => r.role === role).map((r) => r.text))
  const refusedSeen = new Set(readJsonl(F.refused).filter((r) => r.role === role && r.final).map((r) => r.text))
  const todo = texts.filter((t) => !seen.has(t) && !refusedSeen.has(t)).slice(0, Number(arg('--limit', Infinity)))
  let spentToday = spentOn(today()), stop = null, capHit = false, n = 0
  console.log(`fill ${role} (${voiceId}): ${todo.length} texts to decide (${seen.size} done), spent today ${spentToday}, day cap ${DAY_CAP}`)
  const body = (text, approval) => ({ courseCode: COURSE, role, text, voiceId, voiceBound: true, purpose: PURPOSE, ...(approval ? { approval: APPROVAL } : {}) })
  const one = async (text) => {
    if (day(new Date().toISOString()) !== day(new Date(Date.now() - 1).toISOString())) spentToday = spentOn(today())
    if (spentToday + [...text].length > DAY_CAP) { capHit = true; return }
    let r = await call('POST', '/api/audio/render', body(text, false))
    let j = r.json || {}, viaApproval = false
    if (!j.ok && j.code === 'EXISTS_IN_LANGUAGE') {
      const mine = (j.existing || []).find((x) => x.voiceId === voiceId)
      if (mine) { append(F.render, { role, text, audioId: mine.audioId, source: 'donor-cast', charsSpent: 0 }); n++; return }
      viaApproval = true
      r = await call('POST', '/api/audio/render', body(text, true)); j = r.json || {}
    }
    if (r.status < 200 || r.status > 299 || !j.ok) {
      append(F.refused, { role, text, status: r.status, code: j.code || null, error: String(j.error || '').slice(0, 400), final: true })
      // a spend refusal (402 / cap) ends the day; any other refusal is held for this text and the run goes on
      if (r.status === 402 || /CAP|BUDGET|SPEND/i.test(String(j.code || ''))) stop = `${r.status} ${j.code} ${String(j.error || '').slice(0, 200)}`
      return
    }
    spentToday += j.charsSpent || 0; n++
    append(F.render, { role, text, audioId: j.audioId, source: j.source, charsSpent: j.charsSpent || 0, voiceId: j.voiceId || voiceId, viaApproval })
    if (n % 200 === 0) console.log(`fill ${role} ${n}/${todo.length}, today ${spentToday}`)
  }
  const par = Number(arg('--parallel', process.env.FILL_PARALLEL || 4))
  let next = 0
  const worker = async () => { while (!stop && !capHit && next < todo.length) { await waitGreen(); if (stop || capHit) break; if (next >= todo.length) break; const t = todo[next++]; try { await one(t) } catch (e) { stop = `error: ${e.message}` } } }
  await Promise.all([...Array(par).keys()].map(worker))
  console.log(`fill ${role}: ${n} texts this run; today ${spentToday}${capHit ? ' — DAY CAP' : ''}${stop ? ' — STOPPED: ' + stop : ''}`)
  if (stop) return 2
  if (capHit) return 4
  return 0
}

/** cs #717: presentations (one intro line per LEGO) on the course presentation voice; the render route links role
 *  presentation + legoId itself. Text from the read-only dry run of regenerate-presentations (full:true). */
async function presFill() {
  const voiceId = await cast('presentation')
  const pf = path.join(DIR, 'presentations.json')
  if (!fs.existsSync(pf)) {
    const r = await call('POST', `/api/audio/regenerate-presentations/${COURSE}`, { dryRun: true, full: true })
    if (!r.json || !Array.isArray(r.json.presentations)) throw new Error(`presentations dry run: ${r.status} (full:true not live?)`)
    fs.writeFileSync(pf, JSON.stringify(r.json.presentations.map((p) => [p.lego_id, p.presentation_text])))
  }
  const seen = new Set(readJsonl(F.render).filter((r) => r.role === 'presentation').map((r) => r.legoId))
  const refusedSeen = new Set(readJsonl(F.refused).filter((r) => r.role === 'presentation' && r.final).map((r) => r.legoId))
  const todo = JSON.parse(fs.readFileSync(pf, 'utf8')).filter(([id, t]) => t && !seen.has(id) && !refusedSeen.has(id)).slice(0, Number(arg('--limit', Infinity)))
  let spentToday = spentOn(today()), stop = null, capHit = false, n = 0
  console.log(`fill presentation (${voiceId}): ${todo.length} intros to decide, spent today ${spentToday}`)
  for (const [legoId, text] of todo) {
    await waitGreen()
    spentToday = spentOn(today())
    if (spentToday + [...text].length > DAY_CAP) { capHit = true; break }
    const r = await call('POST', '/api/audio/render', { courseCode: COURSE, role: 'presentation', text, legoId, voiceId, voiceBound: true, purpose: PURPOSE + '; presentations on Cartesia (Kai 12:39Z)' })
    const j = r.json || {}
    if (r.status < 200 || r.status > 299 || !j.ok) {
      append(F.refused, { role: 'presentation', legoId, text, status: r.status, code: j.code || null, error: String(j.error || '').slice(0, 400), final: true })
      if (r.status === 402 || /CAP|BUDGET|SPEND/i.test(String(j.code || ''))) { stop = `${r.status} ${j.code}`; break }
      continue
    }
    n++; append(F.render, { role: 'presentation', legoId, text, audioId: j.audioId, source: j.source, charsSpent: j.charsSpent || 0, voiceId: j.voiceId || voiceId, linked: j.legoLinked ?? null })
    if (n % 100 === 0) console.log(`presentation ${n}/${todo.length}, today ${spentOn(today())}`)
  }
  console.log(`fill presentation: ${n} this run${capHit ? ' — DAY CAP' : ''}${stop ? ' — STOPPED: ' + stop : ''}`)
  return stop ? 2 : capHit ? 4 : 0
}

async function link(role) {
  if (role === 'presentation') return 0
  const slots = JSON.parse(fs.readFileSync(F.slots, 'utf8')).filter((s) => s[2] === role)
  const byText = new Map(readJsonl(F.render).filter((r) => r.role === role && r.audioId).map((r) => [r.text, r.audioId]))
  const done = new Set(readJsonl(F.link).filter((r) => r.role === role && (r.ok || r.final)).map((r) => r.key))
  const todo = slots.filter((s) => byText.has(s[3]) && !done.has(`${s[0]}:${s[1]}:${role}`))
  console.log(`link ${role}: ${todo.length} slots`)
  const codes = {}
  for (let i = 0; i < todo.length; i += 500) {
    await waitGreen()
    const b = todo.slice(i, i + 500)
    const r = await call('POST', `/api/production/${COURSE}/link-clip`, { links: b.map((s) => ({ ...slotField(s[0], s[1]), role, audioId: byText.get(s[3]) })) })
    if (!r.json || !Array.isArray(r.json.results)) { console.log(`link batch ${i}: ${r.status} ${JSON.stringify(r.json).slice(0, 300)}`); return 2 }
    r.json.results.forEach((x, k) => {
      const c = x.ok ? (x.changed ? 'changed' : 'same') : x.code
      codes[c] = (codes[c] || 0) + 1
      append(F.link, { key: `${b[k][0]}:${b[k][1]}:${role}`, role, audioId: byText.get(b[k][3]), ok: !!x.ok, changed: !!x.changed, code: x.code || null, error: x.error ? String(x.error).slice(0, 300) : null, final: !x.ok && x.code !== 'RACE', eventId: r.json.eventId || null })
    })
    console.log(`link ${role} ${i + b.length}/${todo.length} event ${r.json.eventId || '-'} ${JSON.stringify(codes)}`)
  }
  return 0
}

function status() {
  const ren = readJsonl(F.render), lk = readJsonl(F.link), rf = readJsonl(F.refused)
  const out = {}
  for (const r of ren) { const k = `${day(r.at)} ${r.role}`; const o = out[k] || (out[k] = { chars: 0, sources: {} }); o.chars += r.charsSpent || 0; o.sources[r.source] = (o.sources[r.source] || 0) + 1 }
  const linkBy = {}; for (const r of lk) { const k = `${day(r.at)} ${r.role}`; const c = r.ok ? (r.changed ? 'linked' : 'same') : 'held:' + r.code; (linkBy[k] = linkBy[k] || {})[c] = (linkBy[k][c] || 0) + 1 }
  const refBy = {}; for (const r of rf) { const c = `${r.role} ${r.status} ${r.code}`; refBy[c] = (refBy[c] || 0) + 1 }
  console.log(JSON.stringify({ render: out, link: linkBy, refused: refBy, events: [...new Set(lk.map((r) => r.eventId).filter(Boolean))].length }, null, 1))
}

async function run() {
  if (!fs.existsSync(F.slots)) await buildSlots()
  for (const role of (arg('--roles', ROLES.join(','))).split(',')) {
    for (;;) {
      const code = role === 'presentation' ? await presFill() : await fill(role)
      await link(role)
      if (code === 0) break
      if (code === 2) { status(); return 2 }
      const t = new Date(); const wake = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 1, 0, 5)
      console.log(`[day cap] sleeping until ${new Date(wake).toISOString()}`); status()
      await sleep(wake - Date.now())
    }
  }
  status()
  return 0
}

if (require.main === module) {
  const cmd = process.argv[2], role = arg('--role')
  const fn = { pres: presFill, slots: buildSlots, fill: () => fill(role), link: () => link(role), run, status }[cmd]
  if (!fn) { console.error('usage: slk-voice-fill.cjs slots|fill --role R|link --role R|run [--roles a,b]|status'); process.exit(64) }
  Promise.resolve(fn()).then((c) => { if (typeof c === 'number') process.exitCode = c }).catch((e) => { console.error(e); process.exit(1) })
}
